import { Router } from "express";
import staffController from "./staff.controller";
import { IS_MANAGER_AUTH } from "../manager.guard";

export const managerRoutes = Router();
managerRoutes.post("/init", staffController.initManager);
managerRoutes.get(
  "/",
  IS_MANAGER_AUTH(["staff.view"]),
  staffController.getAllStaff,
);
managerRoutes.post("/auth/login", staffController.managerLogin);
managerRoutes.post("/auth/refresh-tokens", staffController.refreshToken);
managerRoutes.post("/auth/logout", staffController.logout);
managerRoutes.post(
  "/invite",
  IS_MANAGER_AUTH(["staff.create", "staff.manage"]),
  staffController.inviteStaff,
);
managerRoutes.get(
  "/roles",
  IS_MANAGER_AUTH(["staff.manage"]),
  staffController.getRoles,
);
managerRoutes.post(
  "/roles",
  IS_MANAGER_AUTH(["staff.manage"]),
  staffController.createRole,
);
managerRoutes.get(
  "/roles/:role_id",
  IS_MANAGER_AUTH(["staff.manage"]),
  staffController.getRole,
);
managerRoutes.patch(
  "/roles/:role_id",
  IS_MANAGER_AUTH(["staff.manage"]),
  staffController.updateRole,
);
managerRoutes.patch(
  "/roles/:role_id/add-permissions",
  IS_MANAGER_AUTH(["staff.manage"]),
  staffController.addPermissionsToRole,
);
managerRoutes.patch(
  "/roles/:role_id/remove-permissions",
  IS_MANAGER_AUTH(["staff.manage"]),
  staffController.removePermissionsFromRole,
);
managerRoutes.patch(
  "/roles/:role_id/toggle",
  IS_MANAGER_AUTH(["staff.manage"]),
  staffController.toggleRole,
);
managerRoutes.patch(
  "/:manager_id/reset-password",
  IS_MANAGER_AUTH(["staff.manage"]),
  staffController.resetStaffPassword,
);
managerRoutes.patch(
  "/:manager_id/change-role",
  IS_MANAGER_AUTH(["staff.manage"]),
  staffController.changeStaffRole,
);
managerRoutes.patch(
  "/:manager_id/toggle-access",
  IS_MANAGER_AUTH(["staff.manage"]),
  staffController.toggleStaff,
);

managerRoutes.get(
  "/summary",
  IS_MANAGER_AUTH(["staff.view"]),
  staffController.getStaffSummary,
);

managerRoutes.get(
  "/permissions",
  IS_MANAGER_AUTH(["staff.manage"]),
  staffController.getPermissions,
);
managerRoutes.get(
  "/dashboard/overview",
  IS_MANAGER_AUTH(["payment.view", "kyc.view", "client.view"]),
  staffController.getDashboardOverview,
);
managerRoutes.get(
  "/profile",
  IS_MANAGER_AUTH([]),
  staffController.getStaffProfile,
);
managerRoutes.get(
  "/:manager_id",
  IS_MANAGER_AUTH(["staff.view"]),
  staffController.getStaff,
);
