import { Job } from "bullmq";
import { createQueue, createWorker } from "../infra/bullmq";
import { format } from "fast-csv";
import fs from "fs";
import fsPromises from "fs/promises";
import path from "path";
import os from "os";
import emailService from "../modules/email/email.service";
import mongoose, { PopulateOptions, QueryFilter } from "mongoose";
import { useLogger } from "./logger.handler";
import { ExportNotificationTemplate } from "../modules/email/templates/manager/export.template";
import { format as dateFnsFormat } from "date-fns";
export interface ExportColumn<T = any> {
  key: keyof T | string;
  header: string;
  formatter?: (value: any, row: T) => any;
}

export interface IExportPayload<T = any> {
  email: string;
  subject: string;
  model: string;
  filter?: QueryFilter<T>;
  projection?: Record<string, 1 | 0>;
  sort?: Record<string, 1 | -1>;
  populate?: PopulateOptions | PopulateOptions[];
  columns: ExportColumn<T>[];
  fileName: string;
}

export const exportQueue = createQueue<IExportPayload>("exportQueue");

useLogger.info("[exportQueue] Queue created: exportQueue");

const getValue = (obj: any, path: string) =>
  path.split(".").reduce((o, key) => o?.[key], obj);

createWorker<IExportPayload>(
  "exportQueue",
  async (job: Job<IExportPayload>) => {
    useLogger.info(
      `[Export Queue] Job ${job.id} started for ${job.data.email}`,
    );

    let filePath = "";

    try {
      const {
        email,
        subject,
        filter = {},
        projection,
        sort,
        columns,
        fileName,
        populate,
        model: modelName,
      } = job.data;

      const model = mongoose.model(modelName);

      useLogger.info("[Export Queue] Preparing query...");

      let query = model.find(filter, projection).sort(
        sort ?? {
          created_at: -1,
        },
      );

      if (populate) {
        query = query.populate(populate);
      }

      filePath = path.join(os.tmpdir(), `${Date.now()}-${fileName}.csv`);

      useLogger.info(`[Export Queue] Writing CSV to ${filePath}`);

      const writeStream = fs.createWriteStream(filePath);

      const csvStream = format({
        headers: columns.map((column) => column.header),
      });

      csvStream.pipe(writeStream);

      let count = 0;

      const cursor = query.lean().cursor();

      for await (const record of cursor) {
        const row = columns.map((column) => {
          const value = getValue(record, column.key as string);

          return column.formatter ? column.formatter(value, record) : value;
        });

        csvStream.write(row);

        count++;

        if (count % 1000 === 0) {
          useLogger.info(`[Export Queue] Processed ${count} records`);

          await job.updateProgress(count);
        }
      }

      csvStream.end();

      await new Promise<void>((resolve, reject) => {
        writeStream.on("finish", resolve);
        writeStream.on("error", reject);
      });

      useLogger.info(`[Export Queue] CSV created (${count} records)`);

      useLogger.info(`[Export Queue] Sending email to ${email}`);

      const emailSent = await emailService.sendEmail({
        to: email,
        subject,

        html: ExportNotificationTemplate({
          params: {
            exportName: fileName,
            recordCount: count,
            generatedAt: dateFnsFormat(new Date(), "dd MMM yyyy, HH:mm"),
          },
        }),
        attachments: [
          {
            filename: `${fileName}.csv`,
            path: filePath,
          },
        ],
      });

      if (!emailSent) {
        throw new Error("Failed to send export email");
      }

      useLogger.info("[Export Queue] Email sent successfully");

      await fsPromises.unlink(filePath);

      useLogger.info("[Export Queue] Temporary file deleted");

      useLogger.info(`[Export Queue] Job ${job.id} completed successfully`);
    } catch (error) {
      useLogger.error(error, `[Export Queue] Job ${job.id} failed:`);

      throw error;
    } finally {
      if (filePath) {
        try {
          await fsPromises.access(filePath);
          await fsPromises.unlink(filePath);

          useLogger.info("[Export Queue] Cleanup completed");
        } catch {}
      }
    }
  },
);
