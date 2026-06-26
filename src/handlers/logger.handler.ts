import pino from "pino";
import { ENV, IS_PROD } from "../config";

export const useLogger = pino({
  level: IS_PROD ? "info" : "debug",
});
