import { Worker } from "bullmq";
import { ENV } from "../../../config";
import { useLogger } from "../../../handlers";
import { createQueue } from "../../../infra";
import redisClient from "../../../infra/redis";
import { redlock } from "../../../infra/redis-lock";
import ChallengeAccount, {
  ChallengeAccountStatus,
  IChallengeAccount,
} from "../models/challenge-account.model";
import { IChallengeType } from "../models";
import { IUser } from "../../user/models";
import exnessService from "../../shared/exness/exness.service";
import challengeService from "../challenge.service";
import notificationService from "../../notification/notification.service";
import { NotificationType } from "../../notification/models";
import emailService from "../../email/email.service";
import { DrawdownAlertTemplate } from "../../email/templates";
import {
  computeDrawdown,
  parseWarningLevels,
  pendingAlerts,
  PendingAlert,
} from "../drawdown/drawdown";
import { ChallengePhases } from "../types";

const logger = useLogger;
const QUEUE = "exness-equity-monitor";
const JOB_ID = "exness-equity-monitor";
const LOCK = "lock:exness-equity-monitor";
const CONCURRENCY = 5;

const monitorQueue = createQueue(QUEUE);

export const startExnessEquityMonitor = async () => {
  if (ENV.ACCOUNT_PROVIDER !== "exness") return;
  if (!exnessService.isConfigured()) {
    logger.warn(
      { event: "exness_monitor_disabled" },
      "ACCOUNT_PROVIDER=exness but EXN_API_KEY / EXN_PRIVATE_KEY are missing; equity monitor not started",
    );
    return;
  }
  const existing = await monitorQueue.getRepeatableJobs();
  if (existing.some((j) => j.name === JOB_ID)) return;
  await monitorQueue.add(
    JOB_ID,
    {},
    {
      jobId: JOB_ID,
      repeat: { every: ENV.EQUITY_MONITOR_INTERVAL_SECONDS * 1000 },
      removeOnComplete: true,
      removeOnFail: 50,
    },
  );
  logger.info({ event: "exness_monitor_started" }, "Exness equity monitor registered");
};

const notifyUser = async (
  account: IChallengeAccount,
  user: IUser,
  type: IChallengeType,
  alert: PendingAlert,
  equity: number,
) => {
  const breach = alert.level === "breach";
  const label = alert.kind === "daily" ? "daily drawdown" : "max drawdown";
  const title = breach
    ? alert.kind === "daily"
      ? "Daily Loss Breach"
      : "Max Loss Breach"
    : `Drawdown warning: ${Math.floor(alert.usedPct)}% of ${label} limit used`;
  const message = breach
    ? `Account ${account.login} breached its ${label} limit (${alert.drawdownPct.toFixed(2)}% / ${alert.limitPct}%).`
    : `Account ${account.login} is at ${alert.drawdownPct.toFixed(2)}% ${label} (limit ${alert.limitPct}%).`;

  await notificationService.recordNotification({
    user: user._id.toString(),
    type: NotificationType.CHALLENGE,
    title,
    message,
    meta: {
      challenge_account_id: account._id,
      login: account.login,
      challenge_name: type.name,
      account_size: account.starting_balance,
      alert_kind: alert.kind,
      alert_level: alert.level,
    },
    broadcast: true,
  });

  await emailService.useEmailQueue({
    to: user.email,
    subject: breach
      ? `Account ${account.login}: ${label} limit breached`
      : `Account ${account.login}: ${Math.floor(alert.usedPct)}% of ${label} limit used`,
    html: DrawdownAlertTemplate({
      user,
      params: {
        login: account.login,
        kind: alert.kind,
        level: alert.level,
        drawdown_pct: alert.drawdownPct,
        limit_pct: alert.limitPct,
        used_pct: alert.usedPct,
        equity,
        platform_url: ENV.PLATFORM_LOGIN_URL,
      },
    }),
  });
};

export const checkAccount = async (id: string) => {
  const account = await ChallengeAccount.findById(id)
    .populate<{ user: IUser }>("user")
    .populate<{ challenge_type: IChallengeType }>("challenge_type");
  if (!account || account.status !== ChallengeAccountStatus.ACTIVE) return;

  const { equity, balance } = await exnessService.getAccountEquity(account.login);

  const today = new Date().toISOString().slice(0, 10);
  const rolled = account.day_start_date !== today;
  const dayStartEquity = rolled
    ? equity
    : (account.day_start_equity ?? account.starting_balance);

  const rules =
    account.challenge_type.phases.find((p) => p.phase === account.phase) ??
    account.challenge_type.phases[0];
  const limits = {
    dailyLimitPct: rules.daily_drawdown,
    maxLimitPct: rules.max_drawdown,
  };

  const state = computeDrawdown({
    startingBalance: account.starting_balance,
    dayStartEquity,
    equity,
    ...limits,
  });

  // yesterday's daily keys are dropped on roll-over
  const sentKeys = rolled
    ? account.drawdown_alerts_sent.filter((k) => !k.startsWith("daily:"))
    : account.drawdown_alerts_sent;

  const { fire, markKeys } = pendingAlerts(
    state,
    limits,
    sentKeys,
    parseWarningLevels(ENV.DRAWDOWN_WARNING_LEVELS),
    today,
  );

  const breach = fire.find((a) => a.level === "breach");
  const sb = account.starting_balance;

  await ChallengeAccount.updateOne(
    { _id: account._id },
    {
      $set: {
        balance,
        equity,
        last_synced_at: new Date(),
        day_start_equity: dayStartEquity,
        day_start_date: today,
        drawdown_alerts_sent: [...sentKeys, ...markKeys],
        "challenge_progress.max_daily_loss.current": (state.dailyPct / 100) * sb,
        "challenge_progress.max_loss.current": (state.maxPct / 100) * sb,
        ...(breach && {
          status: ChallengeAccountStatus.BREACHED,
          breached_at: new Date(),
          breached_reason:
            breach.kind === "daily" ? "daily_drawdown" : "max_drawdown",
        }),
      },
    },
  );

  if (breach) {
    await challengeService
      .recordPhaseHistory(account._id.toString(), {
        phase: account.phase as ChallengePhases,
        target: account.challenge_targets.profit_target,
        achieved: Math.max(0, equity - sb),
        days_traded: account.days_traded,
        status: ChallengeAccountStatus.BREACHED,
        completed_at: new Date(),
      })
      .catch((e: any) => logger.error({ err: e?.message }, "phase history failed"));
  }

  // Notify after persisting, so a crash can never cause duplicate alerts.
  for (const alert of fire) {
    try {
      await notifyUser(account, account.user, account.challenge_type, alert, equity);
    } catch (e: any) {
      logger.error(
        { event: "drawdown_notify_failed", login: account.login, error: e?.message },
        "Failed to send drawdown notification",
      );
    }
  }
};

export const exnessEquityMonitorWorker = new Worker(
  QUEUE,
  async () => {
    if (ENV.ACCOUNT_PROVIDER !== "exness" || !exnessService.isConfigured()) return;
    let lock;
    try {
      lock = await redlock.acquire(
        [LOCK],
        Math.max(ENV.EQUITY_MONITOR_INTERVAL_SECONDS - 5, 10) * 1000,
      );
    } catch {
      return; // another instance is already running this tick
    }
    try {
      const ids = (
        await ChallengeAccount.find({
          provider: "exness",
          status: ChallengeAccountStatus.ACTIVE,
        }).select("_id")
      ).map((a) => a._id.toString());

      for (let i = 0; i < ids.length; i += CONCURRENCY) {
        await Promise.all(
          ids.slice(i, i + CONCURRENCY).map((id) =>
            checkAccount(id).catch((e: any) =>
              logger.error(
                { event: "exness_equity_check_failed", id, error: e?.message },
                "Equity check failed",
              ),
            ),
          ),
        );
      }
    } finally {
      await lock?.release().catch(() => {});
    }
  },
  { connection: redisClient },
);
