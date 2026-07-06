import { Job } from "bullmq";
import { createWorker } from "./../../../infra";
import ChallengeAccount from "../models/challenge-account.model";
import { IEnqueueAccounForSync } from "../queues";
import { useLogger } from "../../../handlers";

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
      const account = await ChallengeAccount.findById(accountId);

      if (!account) {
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

      await ChallengeAccount.updateOne(
        { _id: accountId },
        {
          $set: {
            balance,
            equity,
            last_synced_at: new Date(),
            updated_at: new Date(),
          },
        },
      );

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

      logger.info(
        {
          event: "account_sync_duration",
          jobId: job.id,
          durationMs: Date.now() - startTime,
        },
        "Sync completed",
      );

      return;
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

      return;
    }
  },
  1,
  {
    limiter: {
      max: 5,
      duration: 10_000,
    },
  },
);
