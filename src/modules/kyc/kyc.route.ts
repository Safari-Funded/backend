import { Router } from "express";
import kycController from "./kyc.controller";
import { IS_USER_AUTH } from "../../middlewares";
import { IS_MANAGER_AUTH } from "../manager/manager.guard";

export const kycRoutes = Router();

kycRoutes.get("/", IS_USER_AUTH(), kycController.getMyKycs);
kycRoutes.get(
  "/manager/all",
  IS_MANAGER_AUTH(["kyc.view"]),
  kycController.getKycs,
);
kycRoutes.patch(
  "/manager/:kyc_id/update",
  IS_MANAGER_AUTH(["kyc.manage"]),
  kycController.updateKyc,
);
kycRoutes.get("/state", IS_USER_AUTH(), kycController.getKycState);
kycRoutes.post("/submit/single", IS_USER_AUTH(), kycController.submitSingleKyc);
kycRoutes.post("/submit/multiple", IS_USER_AUTH(), kycController.submitBulkKyc);
