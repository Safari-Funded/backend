import mongoose from "mongoose";
import { ENV } from "./env.config";
import { useLogger } from "../handlers";
mongoose.set("strictQuery", false);
async function connectDb(retries = 5, delay = 5000): Promise<void> {
  let attempts = 0;

  while (attempts < retries) {
    try {
      await mongoose.connect(ENV.MONGO_URI);
      useLogger.info("Connected to MongoDB");
      return;
    } catch (err: any) {
      attempts += 1;
      useLogger.error(
        `MongoDB connection failed (attempt ${attempts}): ${err.message}`,
      );

      if (attempts < retries) {
        useLogger.info(`Retrying in ${delay / 1000} seconds...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      } else {
        useLogger.error("Failed to connect to MongoDB after maximum retries");
        throw err;
      }
    }
  }
}

export default connectDb;
