import { Job } from "bullmq";
import { createQueue, createWorker } from "../../infra";
import { useLogger } from "../../handlers";
import paymentService from "./payment.service";

export const paymentQueue = createQueue<{ reference: string }>("paymentQueue");
useLogger.info("[Payment Queue] Queue created: paymentQueue");
createWorker<{ reference: string }>(
  "paymentQueue",
  async (job: Job<{ reference: string }>) => {
    useLogger.info(
      `[Payment Queue] Processing job id=${job.id} for ${job.data.reference}`,
    );
    try {
      await paymentService.processPaymentCharge(job.data.reference);
      useLogger.info(
        `[Payment Queue] Successfully processed: ${job.data.reference}`,
      );
    } catch (err) {
      useLogger.error(
        err,
        `[Payment Queue] Failed to process: ${job.data.reference}:`,
      );
      throw err;
    }
  },
  5,
);
