import { Router } from "express";
import multer from "multer";
import exnessPoolController from "../shared/exness/exness-pool.controller";
import challengeController from "./challenge.controller";
import { IS_USER_AUTH } from "../../middlewares";
import { IS_MANAGER_AUTH } from "../manager/manager.guard";

export const challengeRoutes = Router();

challengeRoutes.get("/types", challengeController.getChallengeTypes);
challengeRoutes.get(
  "/accounts",
  IS_USER_AUTH(),
  challengeController.getChallengeAccounts,
);
challengeRoutes.get(
  "/manager/accounts",
  IS_MANAGER_AUTH(["challenge.view"]),
  challengeController.getManagerChallengeAccounts,
);
challengeRoutes.get(
  "/manager/accounts/metrics",
  IS_MANAGER_AUTH(["challenge.view"]),
  challengeController.getAllChallengeAccountMetrics,
);
challengeRoutes.post(
  "/manager/accounts/:account_id/upgrade",
  IS_MANAGER_AUTH(["challenge.manage"]),
  challengeController.upgradeAccount,
);
challengeRoutes.post(
  "/manager/accounts/:account_id/breach",
  IS_MANAGER_AUTH(["challenge.manage"]),
  challengeController.breachAccount,
);
challengeRoutes.post(
  "/manager/accounts/:account_id/activate",
  IS_MANAGER_AUTH(["challenge.manage"]),
  challengeController.reactivateAccount,
);
challengeRoutes.get(
  "/manager/accounts/:account_id",
  IS_MANAGER_AUTH(["challenge.view"]),
  challengeController.getManagerChallengeAccount,
);
challengeRoutes.get(
  "/accounts/via-login/:login",
  IS_USER_AUTH(),
  challengeController.getChallengeAccountByLogin,
);
challengeRoutes.get(
  "/accounts/:account_id",
  IS_USER_AUTH(),
  challengeController.getChallengeAccount,
);
challengeRoutes.post(
  "/types/new",
  IS_MANAGER_AUTH(["challenge.manage"]),
  challengeController.createChallengeType,
);
challengeRoutes.get(
  "/types/overview",
  IS_MANAGER_AUTH(["challenge.view"]),
  challengeController.getChallengeTypesOverview,
);
challengeRoutes.get(
  "/types/breakdown",
  IS_MANAGER_AUTH(["challenge.view"]),
  challengeController.getChallengeTypesBreakdown,
);
challengeRoutes.patch(
  "/types/:challenge_type_id",
  IS_MANAGER_AUTH(["challenge.manage"]),
  challengeController.updateChallengeType,
);
challengeRoutes.get(
  "/types/:challenge_type_id",
  IS_MANAGER_AUTH(["challenge.view"]),
  challengeController.getChallengeType,
);

const poolUpload = multer({ dest: "tmp/", limits: { fileSize: 2 * 1024 * 1024 } });
challengeRoutes.post(
  "/manager/exness-pool/import",
  IS_MANAGER_AUTH(["challenge.manage"]),
  poolUpload.single("file"),
  exnessPoolController.importCsv,
);
challengeRoutes.get(
  "/manager/exness-pool/stock",
  IS_MANAGER_AUTH(["challenge.view"]),
  exnessPoolController.stock,
);
