import redisClient from "../../infra/redis";
import { accountSyncQueue } from "./queues/account-sync.queue";

const SYNC_TOTAL_KEY = "account-sync:total";
const SYNC_COMPLETED_KEY = "account-sync:completed";

const SYNC_TTL = 60 * 60 * 2;

export const startSyncTracking = async (total: number) => {
  await redisClient
    .multi()
    .set(SYNC_TOTAL_KEY, total, "EX", SYNC_TTL)
    .set(SYNC_COMPLETED_KEY, 0, "EX", SYNC_TTL)
    .exec();
};

export const isSyncRunning = async () => {
  const counts = await accountSyncQueue.getJobCounts(
    "waiting",
    "active",
    "delayed",
  );

  return counts.waiting + counts.active + counts.delayed > 0;
};

export const markSyncCompleted = async () => {
  const completed = await redisClient.incr(SYNC_COMPLETED_KEY);

  const total = Number((await redisClient.get(SYNC_TOTAL_KEY)) || 0);

  if (total > 0 && completed >= total) {
    await clearSyncTracking();
  }
};

export const getSyncProgress = async () => {
  const [total, completed] = await Promise.all([
    redisClient.get(SYNC_TOTAL_KEY),
    redisClient.get(SYNC_COMPLETED_KEY),
  ]);

  return {
    total: Number(total || 0),
    completed: Number(completed || 0),
  };
};

export const clearSyncTracking = async () => {
  await redisClient.del(SYNC_TOTAL_KEY, SYNC_COMPLETED_KEY);
};

export const getSyncStatus = async () => {
  const [counts, total, completed] = await Promise.all([
    accountSyncQueue.getJobCounts("waiting", "active", "delayed", "failed"),
    redisClient.get(SYNC_TOTAL_KEY),
    redisClient.get(SYNC_COMPLETED_KEY),
  ]);

  const totalAccounts = Number(total || 0);
  const completedAccounts = Number(completed || 0);

  const running = counts.waiting + counts.active + counts.delayed > 0;

  return {
    running,
    total: totalAccounts,
    completed: completedAccounts,
    failed: counts.failed,
    remaining: Math.max(totalAccounts - completedAccounts, 0),
    progress:
      totalAccounts > 0
        ? Math.round((completedAccounts / totalAccounts) * 100)
        : 0,
    queue: counts,
  };
};
