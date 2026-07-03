import dotenv from "dotenv";

dotenv.config({ override: true });

import express from "express";
const app = express();
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import { healthRoutes, appRoutes } from "./router";
import connectDb from "./config/db.config";
import { ENV } from "./config";
import { requestLogger } from "./handlers/request-logger.handler";
import "./bootstrap";
const allowedOrigins = (ENV.ALLOWED_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const registerMiddlewares = () => {
  app.use(requestLogger);
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error("Not allowed by CORS"), false);
      },
      credentials: true,
    }),
  );
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
};

registerMiddlewares();
connectDb();

app.use(`/health`, healthRoutes);
app.use(`/${ENV.API_VERSION}`, appRoutes);

export default app;
