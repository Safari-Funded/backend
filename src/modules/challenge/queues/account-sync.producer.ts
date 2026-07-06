import { IMtrPropTradingAccess } from "../../shared/matchtrade/types";
import { accountSyncQueue } from "./account-sync.queue";
export interface IEnqueueAccounForSync {
  accountId: string;
  login: number;
  balance: number;
  equity: number;
  access: IMtrPropTradingAccess;
}
export const enqueueAccountSync = async (payload: IEnqueueAccounForSync) => {
  await accountSyncQueue.add("sync", payload, {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 5000,
    },
    removeOnComplete: true,
    removeOnFail: false,
  });
};
