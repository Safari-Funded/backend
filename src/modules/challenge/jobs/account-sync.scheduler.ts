import { Job } from "bullmq";
import { enqueueAccountSync } from "../queues/account-sync.producer";
import { createQueue } from "../../../infra";
import redisClient from "../../../infra/redis";
import ChallengeAccount, {
  ChallengeAccountStatus,
} from "../models/challenge-account.model";
import matchtradeService from "../../shared/matchtrade/matchtrade.service";

export const startAccountSyncScheduler = async () => {
  console.log("🟡 [Scheduler] Initializing account sync scheduler...");
  const existing = await schedulerQueue.getRepeatableJobs();

  console.log(`📌 [Scheduler] Existing repeat jobs: ${existing.length}`);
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
  console.log("🟢 [Scheduler] Repeat job registered (every 5 minutes)");
};
const schedulerQueue = createQueue("account-sync-scheduler");

export const accountSyncSchedulerWorker = new (require("bullmq").Worker)(
  "account-sync-scheduler",
  async (job: Job) => {
    console.log(`🚀 [Scheduler Worker] Job started: ${job.id}`);

    // 1. Get active challenge accounts
    const oneMinuteAgo = new Date(Date.now() - 60 * 1000);

    const accounts = await ChallengeAccount.find({
      status: ChallengeAccountStatus.ACTIVE,
      $or: [
        { last_synced_at: { $exists: false } },
        { last_synced_at: { $lt: oneMinuteAgo } },
      ],
    })
      .sort({ created_at: -1 })
      .select("login mtr_uuid");

    console.log(`📦 Found ${accounts.length} active accounts`);

    if (!accounts.length) return;

    const logins = accounts.map((a) => a.login);

    // 2. Fetch MatchTrade bulk data
    const mtrAccounts = await matchtradeService.getBulkPropAccounts({
      logins,
    });

    // 3. Map by login for O(1) lookup
    const mtrMap = new Map<number, (typeof mtrAccounts)[number]>();

    for (const acc of mtrAccounts) {
      mtrMap.set(acc.login, acc);
    }

    let queued = 0;

    // 4. Merge + enqueue
    for (const acc of accounts) {
      const mtr = mtrMap.get(acc.login);

      if (!mtr) {
        console.warn(`⚠️ No MatchTrade data for login ${acc.login}`);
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

    console.log(`✅ Enqueued ${queued} enriched account sync jobs`);
  },
  {
    connection: redisClient,
  },
);
