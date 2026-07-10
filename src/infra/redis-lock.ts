import Redlock from "redlock";
import redisClient from "./redis";

export const redlock = new Redlock([redisClient], {
  retryCount: 0,
  retryDelay: 200,
  retryJitter: 100,
});

redlock.on("error", (error) => {
  console.error("Redis lock error:", error);
});
