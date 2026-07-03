import { Router } from "express";
import challengeController from "./challenge.controller";

export const challengeRoutes = Router();

challengeRoutes.get("/types", challengeController.getChallengeTypes);
// challengeRoutes.post("/types/new", challengeController.createChallengeType);
