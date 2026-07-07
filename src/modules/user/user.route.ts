import { Router } from "express";
import userController from "./user.controller";
import { IS_USER_AUTH } from "../../middlewares";
import { IS_MANAGER_AUTH } from "../manager/manager.guard";

export const userRoutes = Router();

userRoutes.get("/me", IS_USER_AUTH(), userController.getProfile);
userRoutes.get(
  "/me/lifetime-stats",
  IS_USER_AUTH(),
  userController.getLifetimeStats,
);
userRoutes.get(
  "/me/pending-tasks",
  IS_USER_AUTH(),
  userController.getPendingTask,
);
userRoutes.patch("/me", IS_USER_AUTH(), userController.updateProfile);
userRoutes.patch("/me/avatar", IS_USER_AUTH(), userController.changeAvatar);
userRoutes.patch(
  "/me/change-password",
  IS_USER_AUTH(),
  userController.changePassword,
);

userRoutes.get(
  "/all",
  IS_MANAGER_AUTH(["client.view"]),
  userController.getAllUsers,
);
userRoutes.get(
  "/summary",
  IS_MANAGER_AUTH(["client.view"]),
  userController.getUserSummary,
);
userRoutes.patch(
  "/:user_id/toggle-access",
  IS_MANAGER_AUTH(["client.manage"]),
  userController.toggleUser,
);
userRoutes.get(
  "/:user_id",
  IS_MANAGER_AUTH(["client.view"]),
  userController.getUser,
);
