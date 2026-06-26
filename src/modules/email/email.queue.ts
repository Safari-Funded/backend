import { Job } from "bullmq";
import emailService from "./email.service";

import { EmailInterface } from "./types";
import { createQueue, createWorker } from "../../infra";
import { useLogger } from "../../handlers";

export const emailQueue = createQueue<EmailInterface>("emailQueue");
useLogger.info("[EmailQueue] Queue created: emailQueue");
createWorker<EmailInterface>(
  "emailQueue",
  async (job: Job<EmailInterface>) => {
    useLogger.info(
      `[EmailQueue] Processing job id=${job.id} for ${job.data.to}`,
    );
    try {
      await emailService.sendEmail(job.data);
      useLogger.info(`[EmailQueue] Successfully sent email to ${job.data.to}`);
    } catch (err) {
      useLogger.error(
        err,
        `[EmailQueue] Failed to send email to ${job.data.to}:`,
      );
      throw err;
    }
  },
  5,
);
