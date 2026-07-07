import { Router } from "express";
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
// challengeRoutes.post("/types/new", challengeController.createChallengeType);
