import { Router } from "express";
import { IS_USER_AUTH } from "../../middlewares";
import payoutAccountController from "./payout-account.controller";

export const payoutAccountRoutes = Router();

payoutAccountRoutes.get("/", payoutAccountController.getMyPayoutAccounts);
payoutAccountRoutes.post("/", payoutAccountController.createPayoutAccount);
payoutAccountRoutes.patch(
  "/:account_id",
  payoutAccountController.setDefaultPayoutAccount,
);
payoutAccountRoutes.delete(
  "/:account_id",
  payoutAccountController.deletePayoutAccount,
);
