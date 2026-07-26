import { Router } from "express";
import { IS_USER_AUTH } from "../../middlewares";
import { IS_MANAGER_AUTH } from "../manager/manager.guard";
import certificateController from "./certificate.controller";

export const certificateRoutes = Router();
certificateRoutes.get(
  "/",
  IS_USER_AUTH(),
  certificateController.getAllCertificates,
);
certificateRoutes.get(
  "/manager/all",
  IS_MANAGER_AUTH(["client.view"]),
  certificateController.getManagerCertificates,
);
certificateRoutes.get(
  "/manager/metrics",
  IS_MANAGER_AUTH(["client.view"]),
  certificateController.getCertificateMetrics,
);
certificateRoutes.get(
  "/manager/:certifcateId",
  IS_MANAGER_AUTH(["client.view"]),
  certificateController.getSingleCertificate,
);
certificateRoutes.get(
  "/:certificateId",
  IS_USER_AUTH(),
  certificateController.getCertificate,
);
