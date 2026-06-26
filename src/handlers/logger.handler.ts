import pino from "pino";
import { ENV, IS_PROD } from "../config";

export const useLogger = pino({
  level: IS_PROD ? "info" : "debug",

  base: {
    service: "api",
  },

  transport: IS_PROD
    ? undefined
    : {
        target: "pino-pretty",
        options: {
          colorize: true,
          translateTime: "SYS:standard",
          ignore: "pid,hostname",
        },
      },
});
