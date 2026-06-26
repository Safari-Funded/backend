import { Router } from "express";
import userController from "./user.controller";
import { IS_USER_AUTH } from "../../middlewares";

export const userRoutes = Router();

userRoutes.get("/me", IS_USER_AUTH(), userController.getProfile);
