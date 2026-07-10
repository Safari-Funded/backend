import { Job } from "bullmq";
import { createWorker } from "./../../../infra";
import ChallengeAccount, {
  ChallengeAccountStatus,
} from "../models/challenge-account.model";
import { IEnqueueAccounForSync } from "../queues";
import { useLogger } from "../../../handlers";
import matchtradeService from "../../shared/matchtrade/matchtrade.service";
import { ChallengePhases } from "../types";
import { markSyncCompleted } from "../account-sync.state";
import challengeService from "../challenge.service";
import notificationService from "../../notification/notification.service";
import { NotificationType } from "../../notification/models";
import { IChallengeType } from "../models";

const logger = useLogger;

export const accountSyncWorker = createWorker<IEnqueueAccounForSync>(
  "account-sync",
  async (job: Job<IEnqueueAccounForSync>) => {
    const startTime = Date.now();

    const { accountId, balance, equity } = job.data;

    logger.info(
      {
        event: "account_sync_start",
        jobId: job.id,
        accountId,
      },
      "Account sync started",
    );

    try {
      const account = await ChallengeAccount.findById(accountId).populate<{
        challenge_type: IChallengeType;
      }>("challenge_type");

      if (!account || !account.mtr_uuid) {
        logger.warn(
          {
            event: "account_not_found",
            accountId,
            jobId: job.id,
          },
          "Account not found, skipping sync",
        );

        return;
      }

      const challengeStats = await matchtradeService.getTradingTargets(
        account.mtr_uuid,
      );

      const hasBreachedMaxLoss =
        challengeStats.maxLoss.current >= challengeStats.maxLoss.target;

      const hasBreachedMaxDailyLoss =
        challengeStats.maxDailyLoss.current >=
        challengeStats.maxDailyLoss.target;

      const isBreached = hasBreachedMaxLoss || hasBreachedMaxDailyLoss;

      const hasReachedProfitTarget =
        challengeStats.profitTarget.current >=
        challengeStats.profitTarget.target;

      const isPassed =
        account.phase !== ChallengePhases.FUNDED && hasReachedProfitTarget;

      await ChallengeAccount.updateOne(
        {
          _id: accountId,
        },
        {
          $set: {
            balance,
            equity,

            last_synced_at: new Date(),
            updated_at: new Date(),

            days_traded: challengeStats.daysTraded,

            ...(isBreached && {
              status: ChallengeAccountStatus.BREACHED,
              breached_at: new Date(),
            }),

            ...(isPassed && {
              is_ready_for_evaluation: true,
            }),

            challenge_progress: {
              days_traded: challengeStats.daysTraded,

              active_days: challengeStats.activeDays,

              profit: challengeStats.profit ?? null,

              max_daily_loss: {
                current: challengeStats.maxDailyLoss.current,
                target: challengeStats.maxDailyLoss.target,
              },

              max_loss: {
                current: challengeStats.maxLoss.current,
                target: challengeStats.maxLoss.target,
              },

              profit_target: {
                current: challengeStats.profitTarget.current,
                target: challengeStats.profitTarget.target,
              },
            },
          },
        },
      );
      if (isBreached) {
        try {
          await challengeService.recordPhaseHistory(accountId, {
            phase: account.phase,
            target: challengeStats.profitTarget.target,
            achieved: challengeStats.profitTarget.current,
            days_traded: challengeStats.daysTraded,
            status: ChallengeAccountStatus.BREACHED,
            completed_at: new Date(),
          });
          notificationService.recordNotification({
            user: account.user._id.toString(),
            type: NotificationType.CHALLENGE,
            title: hasBreachedMaxLoss ? "Max Loss Breach" : "Daily Loss Breach",
            message:
              "Your trading account has been disabled due to a drawdown breach",
            meta: {
              challenge_account_id: account._id,
              login: account.login,
              challenge_name: account.challenge_type.name,
              account_size: account.starting_balance,
            },
            broadcast: true,
          });
        } catch (error) {}
      }

      logger.info(
        {
          event: "account_sync_success",
          accountId,
          login: account.login,
          balance,
          equity,
        },
        "Account updated successfully",
      );
    } catch (err: any) {
      logger.error(
        {
          event: "account_sync_failed",
          jobId: job.id,
          accountId,
          error: err?.message,
          stack: err?.stack,
        },
        "Account sync failed",
      );

      throw err;
    } finally {
      logger.info(
        {
          event: "account_sync_duration",
          jobId: job.id,
          durationMs: Date.now() - startTime,
        },
        "Sync finished",
      );
    }
  },
  5,
  {
    limiter: {
      max: 5,
      duration: 10_000,
    },
  },
);

accountSyncWorker.on("completed", async (job) => {
  await markSyncCompleted();

  logger.info(
    {
      event: "sync_job_completed",

      jobId: job.id,
    },

    "Account sync completed",
  );
});

accountSyncWorker.on("failed", async (job, error) => {
  if (!job) return;

  const attempts = job.opts.attempts ?? 1;

  const isFinalAttempt = job.attemptsMade >= attempts;

  if (isFinalAttempt) {
    await markSyncCompleted();
  }

  logger.error(
    {
      event: "sync_job_failed",

      jobId: job.id,

      error: error.message,
    },

    "Account sync failed",
  );
});
