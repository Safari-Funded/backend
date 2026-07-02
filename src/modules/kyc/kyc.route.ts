import { Router } from "express";
import kycController from "./kyc.controller";

export const kycRoutes = Router();

kycRoutes.get("/", kycController.getMyKycs);
kycRoutes.get("/state", kycController.getKycState);
kycRoutes.post("/submit/single", kycController.submitSingleKyc);
kycRoutes.post("/submit/multiple", kycController.submitBulkKyc);
