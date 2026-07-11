import axios from "axios";
import httpStatus from "http-status";

import { ApplicationError } from "../handlers";

interface AxiosErrorResponse {
  message?: string;
  error?: string;
  detail?: string;
  errors?: string[] | Record<string, any>;
}

export const ThrowAxiosError = (
  error: unknown,
  fallbackMessage = "An unexpected error occurred",
): never => {
  if (axios.isAxiosError(error)) {
    const responseData = error.response?.data as AxiosErrorResponse | undefined;

    const message =
      responseData?.message ||
      responseData?.error ||
      responseData?.detail ||
      (Array.isArray(responseData?.errors)
        ? responseData.errors.join(", ")
        : undefined) ||
      error.message ||
      fallbackMessage;

    throw new ApplicationError(
      message,
      error.response?.status ?? httpStatus.INTERNAL_SERVER_ERROR,
    );
  }

  if (error instanceof ApplicationError) {
    throw error;
  }

  if (error instanceof Error) {
    throw new ApplicationError(error.message, httpStatus.INTERNAL_SERVER_ERROR);
  }

  throw new ApplicationError(fallbackMessage, httpStatus.INTERNAL_SERVER_ERROR);
};
