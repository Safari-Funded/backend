import { Job } from "bullmq";
import { enqueueAccountSync } from "../queues/account-sync.producer";
import { createQueue } from "../../../infra";
import redisClient from "../../../infra/redis";
import ChallengeAccount, {
  ChallengeAccountStatus,
} from "../models/challenge-account.model";
import matchtradeService from "../../shared/matchtrade/matchtrade.service";
import { useLogger } from "../../../handlers";
import { redlock } from "../../../infra/redis-lock";
import { IS_DEV } from "../../../config";

const SCHEDULER_LOCK = "lock:account-sync-scheduler";
const logger = useLogger;
const schedulerQueue = createQueue("account-sync-scheduler");

const SCHEDULER_JOB_ID = "account-sync-scheduler";

export const startAccountSyncScheduler = async () => {
  logger.info(
    { event: "scheduler_init" },
    "Initializing account sync scheduler",
  );

  const existingJobs = await schedulerQueue.getRepeatableJobs();
  const exists = existingJobs.some((job) => job.name === SCHEDULER_JOB_ID);
  if (exists) {
    logger.info(
      { event: "scheduler_exists" },

      "Scheduler already registered",
    );
    return;
  }
  await schedulerQueue.add(
    SCHEDULER_JOB_ID,
    {},
    {
      jobId: SCHEDULER_JOB_ID,
      repeat: {
        every: 5 * 60 * 1000,
      },
      removeOnComplete: true,
      removeOnFail: false,
    },
  );

  logger.info({ event: "scheduler_registered" }, "Repeat job registered");
};

export const accountSyncSchedulerWorker = new (require("bullmq").Worker)(
  "account-sync-scheduler",
  async (job: Job) => {
    let lock;
    try {
      logger.info(
        { event: "scheduler_job_start", jobId: job.id },
        "Scheduler job started",
      );
      if (IS_DEV) return;
      lock = await redlock.acquire([SCHEDULER_LOCK], 4 * 60 * 1000);

      const oneMinuteAgo = new Date(Date.now() - 60 * 1000);

      const accounts = await ChallengeAccount.find({
        status: ChallengeAccountStatus.ACTIVE,
        provider: { $ne: "exness" },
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
    } catch (error) {
    } finally {
      await lock?.release().catch(() => {});
    }
  },
  {
    connection: redisClient,
  },
);
