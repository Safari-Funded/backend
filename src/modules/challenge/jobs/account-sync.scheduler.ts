import { Job } from "bullmq";
import { enqueueAccountSync } from "../queues/account-sync.producer";
import { createQueue } from "../../../infra";
import redisClient from "../../../infra/redis";
import ChallengeAccount, {
  ChallengeAccountStatus,
} from "../models/challenge-account.model";
import matchtradeService from "../../shared/matchtrade/matchtrade.service";
import { useLogger } from "../../../handlers";

const logger = useLogger;
const schedulerQueue = createQueue("account-sync-scheduler");

export const startAccountSyncScheduler = async () => {
  logger.info(
    { event: "scheduler_init" },
    "Initializing account sync scheduler",
  );

  const existing = await schedulerQueue.getRepeatableJobs();

  logger.info(
    { event: "scheduler_existing_jobs", count: existing.length },
    "Existing repeatable jobs fetched",
  );

  await schedulerQueue.add(
    "schedule-sync",
    {},
    {
      repeat: {
        every: 5 * 60 * 1000,
      },
      removeOnComplete: true,
    },
  );

  logger.info({ event: "scheduler_registered" }, "Repeat job registered");
};

export const accountSyncSchedulerWorker = new (require("bullmq").Worker)(
  "account-sync-scheduler",
  async (job: Job) => {
    logger.info(
      { event: "scheduler_job_start", jobId: job.id },
      "Scheduler job started",
    );

    const oneMinuteAgo = new Date(Date.now() - 60 * 1000);

    const accounts = await ChallengeAccount.find({
      status: ChallengeAccountStatus.ACTIVE,
      is_ready_for_evaluation: false,
      $or: [
        { last_synced_at: null },
        { last_synced_at: { $lt: oneMinuteAgo } },
      ],
    })
      .sort({ created_at: -1 })
      .select("login mtr_uuid");

    logger.info(
      { event: "accounts_fetched", count: accounts.length },
      "Active accounts fetched",
    );

    if (!accounts.length) return;

    const logins = accounts.map((a) => a.login);

    const mtrAccounts = await matchtradeService.getBulkPropAccounts({
      logins,
    });

    const mtrMap = new Map<number, (typeof mtrAccounts)[number]>();

    for (const acc of mtrAccounts) {
      if (acc.login === 935518) {
        console.log(acc);
      }
      mtrMap.set(acc.login, acc);
    }

    let queued = 0;

    for (const acc of accounts) {
      const mtr = mtrMap.get(acc.login);

      if (!mtr) {
        logger.warn(
          { event: "missing_mtr_account", login: acc.login },
          "No MatchTrade data found",
        );
        continue;
      }

      await enqueueAccountSync({
        accountId: acc._id.toString(),
        login: acc.login,
        balance: mtr.financeInfo?.balance ?? acc.balance,
        equity: mtr.financeInfo?.equity ?? acc.equity,
        access: mtr.access,
      });

      queued++;
    }

    logger.info(
      {
        event: "accounts_queued",
        queued,
        total: accounts.length,
        jobId: job.id,
      },
      "Account sync jobs enqueued",
    );
  },
  {
    connection: redisClient,
  },
);
