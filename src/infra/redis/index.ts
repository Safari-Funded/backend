import Redis from "ioredis";
import { ENV } from "../../config/env.config";

const redisClient = new Redis(ENV.REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
  lazyConnect: false,
});

export default redisClient;
