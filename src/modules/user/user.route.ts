import { Router } from "express";
import userController from "./user.controller";

export const userRoutes = Router();

userRoutes.get("/me", userController.getProfile);
userRoutes.get("/me/lifetime-stats", userController.getLifetimeStats);
userRoutes.get("/me/pending-tasks", userController.getPendingTask);
userRoutes.patch("/me", userController.updateProfile);
userRoutes.patch("/me/avatar", userController.changeAvatar);
userRoutes.patch("/me/change-password", userController.changePassword);
