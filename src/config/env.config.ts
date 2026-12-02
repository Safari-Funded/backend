import { useLogger } from "../handlers";
import { z } from "zod";
const envSchema = z.object({
  // Platform
  PORT: z.string(),
  NODE_ENV: z.enum(["development", "production", "staging"]),
  API_VERSION: z.string(),
  BACKEND_URL: z.string(),
  FRONTEND_URL: z.string(),
  ALLOWED_ORIGINS: z.string(),

  // DB
  MONGO_URI: z.string(),

  // AUTH
  JWT_ACCESS_SECRET: z.string(),
  JWT_REFRESH_SECRET: z.string(),

  // INFRA
  REDIS_URL: z.string(),

  // EMAIL
  RESEND_API_KEY: z.string(),
  RESEND_FROM_EMAIL: z.string(),

  // Cloudinary
  CLOUDINARY_CLOUDNAME: z.string(),
  CLOUDINARY_API_KEY: z.string(),
  CLOUDINARY_API_SECRET: z.string(),
  CLOUDINARY_BASE_DIRECTORY: z.string(),

  // Matchtrade
  MATCHTRADE_ENDPOINT: z.string(),
  MATCHTRADE_KEY: z.string(),

  // Transactpay
  TRANSACTPAY_PUBLIC_KEY: z.string(),
  TRANSACTPAY_SECRET_KEY: z.string(),
  TRANSACTPAY_ENCRYPTION_KEY: z.string(),
  TRANSACTPAY_API_URL: z.string(),

  // Korapay
  KORAPAY_PK: z.string(),
  KORAPAY_SK: z.string(),
  KORAPAY_ENC: z.string(),
  KORAPAY_API_URL: z.string(),

  // Openexchange
  OPEN_EXCHANGE_RATES_ID: z.string(),

  // Match2Pay
  MATCH2PAY_API_URL: z.string(),
  MATCH2PAY_API_SECRET: z.string(),
  MATCH2PAY_API_TOKEN: z.string(),

  // QUOTAGUARD
  QUOTAGUARDSTATIC_URL: z.string(),

  // Now Payments
  NOWPAYMENTS_API_KEY: z.string(),
  NOWPAYMENTS_IPN_KEY: z.string(),

  // Account provider: "matchtrade" (default, existing behaviour) or "exness"
  ACCOUNT_PROVIDER: z.enum(["matchtrade", "exness"]).default("matchtrade"),

  // Exness (only needed when ACCOUNT_PROVIDER=exness)
  EXN_API_KEY: z.string().optional(),
  EXN_PRIVATE_KEY: z.string().optional(), // Ed25519 private key, base64 (PKCS8 DER) or PEM
  EXN_GATEWAY_URL: z.string().default("https://api.exness.com"),
  EXN_SNAPSHOT_PATH: z
    .string()
    .default("/v1/trading/accounts/{account_id}/snapshot"),
  EXN_ACCESS_ACCOUNT_ID: z.string().optional(), // an account id used for host discovery
  CREDENTIALS_ENCRYPTION_KEY: z.string().optional(), // 32 bytes, hex or base64
  EQUITY_MONITOR_INTERVAL_SECONDS: z.coerce.number().default(60),
  DRAWDOWN_WARNING_LEVELS: z.string().default("50,80"), // % of limit used
  PLATFORM_LOGIN_URL: z.string().default("https://prop.safarifunded.com/"),
  MT5_SERVER_NAME: z.string().default("Exness-MT5Real"),
});
const parsedEnv = envSchema.safeParse(process.env);
if (!parsedEnv.success) {
  useLogger.info(parsedEnv.error.format(), "❌ Invalid environment variables:");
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
