import { createQueue } from "../../../infra";
import { IEnqueueAccounForSync } from "./account-sync.producer";
export const accountSyncQueue =
  createQueue<IEnqueueAccounForSync>("account-sync");
