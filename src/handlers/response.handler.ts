import { Response } from "express";
import httpStatus from "http-status";
import { ZodError } from "zod";
import { ApplicationError } from "./error.handler";
import { useLogger } from "./logger.handler";
import { ENV, IS_DEV } from "../config";

interface SuccessOptions<T> {
  res: Response;
  data: T;
  message?: string;
  statusCode?: number;
}

interface ErrorOptions {
  res: Response;
  error: unknown;
  logError?: boolean;
  statusCode?: number;
}

export const sendSuccess = <T = any>({
  res,
  data,
  message = "Request successful",
  statusCode = httpStatus.OK,
}: SuccessOptions<T>) => {
  return res.status(statusCode).json({
    status: statusCode,
    message,
    data,
  });
};

const isValidHttpStatus = (code: number) =>
  Object.values(httpStatus).includes(code);

export const sendError = ({
  res,
  error,
  logError = IS_DEV,
  statusCode = httpStatus.INTERNAL_SERVER_ERROR,
}: ErrorOptions) => {
  if (logError) {
    useLogger.error({ err: error }, "Error Handler Logs");
  }

  let finalStatusCode = statusCode;
  let message = "An unknown error occurred";

  if (error instanceof ZodError) {
    finalStatusCode = httpStatus.BAD_REQUEST;
    message = error.errors.map((e) => e.message).join(", ");
  } else if (error instanceof ApplicationError) {
    finalStatusCode = isValidHttpStatus(error.statusCode)
      ? error.statusCode
      : httpStatus.BAD_GATEWAY;
    message = error.message;
  } else if (error instanceof Error) {
    message = error.message;
  }

  return res.status(finalStatusCode).json({
    status: finalStatusCode,
    message,
    data: null,
  });
};
