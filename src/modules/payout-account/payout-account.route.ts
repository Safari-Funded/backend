import { Router } from "express";
import { IS_USER_AUTH } from "../../middlewares";
import payoutAccountController from "./payout-account.controller";
import { IS_MANAGER_AUTH } from "../manager/manager.guard";

export const payoutAccountRoutes = Router();

payoutAccountRoutes.get(
  "/",
  IS_USER_AUTH(),
  payoutAccountController.getMyPayoutAccounts,
);
payoutAccountRoutes.get(
  "/manager/list",
  IS_MANAGER_AUTH(["client.view"]),
  payoutAccountController.getPayoutAccounts,
);
payoutAccountRoutes.post(
  "/",
  IS_USER_AUTH(),
  payoutAccountController.createPayoutAccount,
);
payoutAccountRoutes.patch(
  "/:account_id",
  IS_USER_AUTH(),
  payoutAccountController.setDefaultPayoutAccount,
);
payoutAccountRoutes.delete(
  "/:account_id",
  IS_USER_AUTH(),
  payoutAccountController.deletePayoutAccount,
);
