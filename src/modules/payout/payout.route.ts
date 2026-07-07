import { Router } from "express";
import { IS_USER_AUTH } from "../../middlewares";
import payoutController from "./payout.controller";

export const payoutRoutes = Router();
payoutRoutes.get("/", IS_USER_AUTH(), payoutController.getPayoutHistory);
payoutRoutes.get(
  "/eligible-accounts",
  IS_USER_AUTH(),
  payoutController.getEligibleAccounts,
);
payoutRoutes.post("/request", IS_USER_AUTH(), payoutController.requestPayout);
payoutRoutes.get("/summary", IS_USER_AUTH(), payoutController.getPayoutSummary);
