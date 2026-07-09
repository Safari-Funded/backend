import { Router } from "express";
import { IS_USER_AUTH } from "../../middlewares";
import payoutController from "./payout.controller";
import { IS_MANAGER_AUTH } from "../manager/manager.guard";

export const payoutRoutes = Router();
payoutRoutes.get("/", IS_USER_AUTH(), payoutController.getPayoutHistory);
payoutRoutes.get(
  "/eligible-accounts",
  IS_USER_AUTH(),
  payoutController.getEligibleAccounts,
);
payoutRoutes.post("/request", IS_USER_AUTH(), payoutController.requestPayout);
payoutRoutes.get("/summary", IS_USER_AUTH(), payoutController.getPayoutSummary);
payoutRoutes.get(
  "/manager/summary",
  IS_MANAGER_AUTH(["payout.view"]),
  payoutController.getManagerPayoutSummary,
);
payoutRoutes.get(
  "/manager/breakdown",
  IS_MANAGER_AUTH(["payout.view"]),
  payoutController.getPayoutBreakdown,
);
payoutRoutes.get(
  "/manager/all",
  IS_MANAGER_AUTH(["payout.view"]),
  payoutController.getPayouts,
);
payoutRoutes.patch(
  "/manager/:payout_id/update",
  IS_MANAGER_AUTH(["payout.manage"]),
  payoutController.updatePayout,
);
payoutRoutes.get(
  "/manager/:payout_id",
  IS_MANAGER_AUTH(["payout.view"]),
  payoutController.getPayout,
);
