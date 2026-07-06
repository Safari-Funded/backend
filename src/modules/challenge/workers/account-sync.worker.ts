import { Job } from "bullmq";
import { createWorker } from "./../../../infra";
import ChallengeAccount from "../models/challenge-account.model";
import { IEnqueueAccounForSync } from "../queues";

export const accountSyncWorker = createWorker<IEnqueueAccounForSync>(
  "account-sync",
  async (job: Job<IEnqueueAccounForSync>) => {
    const startTime = Date.now();

    const { accountId, balance, equity } = job.data;

    console.log(`\n🚀 [AccountSync] Job started`);
    console.log(`🆔 Job ID: ${job.id}`);
    console.log(`📦 Account ID: ${accountId}`);

    try {
      const account = await ChallengeAccount.findById(accountId);

      if (!account) {
        console.warn(`⚠️ Account not found, skipping`);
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

      console.log(
        `✅ Updated account ${account.login} | balance=${balance} equity=${equity}`,
      );

      console.log(`⏱ Completed in ${Date.now() - startTime}ms`);

      return;
    } catch (err: any) {
      console.error(`❌ MTR failed`, err?.message || err);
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
