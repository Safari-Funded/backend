import { useLogger } from "../handlers";
import { z } from "zod";
const envSchema = z.object({
  PORT: z.string(),
  NODE_ENV: z.enum(["development", "production", "staging"]),
  API_VERSION: z.string(),
  MONGO_URI: z.string(),
  JWT_ACCESS_SECRET: z.string(),
  JWT_REFRESH_SECRET: z.string(),
  BACKEND_URL: z.string(),
  REDIS_URL: z.string(),
});
const parsedEnv = envSchema.safeParse(process.env);
if (!parsedEnv.success) {
  useLogger.error(
    parsedEnv.error.format(),
    "❌ Invalid environment variables:",
  );
  const missingVariables = Object.keys(envSchema.shape).filter(
    (key) => !process.env[key],
  );
  useLogger.info(missingVariables, "❌ Missing Variables:");
  throw new Error("Environment variables validation failed.");
}
export const ENV = parsedEnv.data;
export const IS_PROD = ENV.NODE_ENV === "production";
export const IS_TEST = ENV.NODE_ENV === "staging";
export const IS_DEV = ENV.NODE_ENV === "development";
