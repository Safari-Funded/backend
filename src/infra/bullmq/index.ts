import { Queue, Worker, Job, WorkerOptions } from "bullmq";
import redisClient from "../redis";

export const createQueue = <T>(name: string) =>
  new Queue<T>(name, {
    connection: redisClient as any,
  });

export const createWorker = <T>(
  name: string,
  processor: (job: Job<T>) => Promise<void>,
  concurrency = 1,
  options: Omit<WorkerOptions, "connection" | "concurrency"> = {},
) =>
  new Worker<T>(name, processor, {
    connection: redisClient as any,
    concurrency,
    ...options,
  });
