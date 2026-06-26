import pinoHttp from "pino-http";
import { useLogger } from "./logger.handler";

export const requestLogger = pinoHttp({
  logger: useLogger,

  genReqId: (req) =>
    req.headers["x-request-id"]?.toString() || crypto.randomUUID(),

  customProps: (req, res) => ({
    requestId: req.id,
    method: req.method,
    url: req.url,
    statusCode: res.statusCode,
  }),

  serializers: {
    req: () => undefined,
    res: () => undefined,
  },
});
