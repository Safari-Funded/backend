import axios from "axios";
import { Router, Request, Response } from "express";
import httpStatus from "http-status";

export const healthRoutes = Router();

healthRoutes.get("/", (_req: Request, res: Response) => {
  return res.status(httpStatus.OK).json({
    status: httpStatus.OK,
    message: "Server is available",
  });
});
healthRoutes.get("/test-internet", async (_req: Request, res: Response) => {
  try {
    const { data } = await axios.get("https://api64.ipify.org?format=json");
    return res.json({
      message: "Internet is working!",
      data,
    });
  } catch {
    return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({
      error: "No internet access",
    });
  }
});
