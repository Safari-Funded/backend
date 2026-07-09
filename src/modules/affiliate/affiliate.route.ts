import { Router } from "express";
import affiliateController from "./affiliate.controller";
import { IS_USER_AUTH } from "../../middlewares";

export const affiliateRoutes = Router();
affiliateRoutes.get(
  "/affiliate-status",
  IS_USER_AUTH(),
  affiliateController.isAffiliate,
);
affiliateRoutes.post(
  "/join",
  IS_USER_AUTH(),
  affiliateController.joinAffiliate,
);
affiliateRoutes.get(
  "/metrics",
  IS_USER_AUTH(),
  affiliateController.getAffiliateMetrics,
);
affiliateRoutes.patch(
  "/:affiliateId/change-code",
  IS_USER_AUTH(),
  affiliateController.changeAffiliateCode,
);
affiliateRoutes.get(
  "/payout/history",
  IS_USER_AUTH(),
  affiliateController.getAllAffiliatePayouts,
);
affiliateRoutes.post(
  "/payout/request",
  IS_USER_AUTH(),
  affiliateController.requestAffiliatePayout,
);
