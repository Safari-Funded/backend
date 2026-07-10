import { Router } from "express";
import notificationController from "./notification.controller";
import { IS_USER_AUTH } from "../../middlewares";

export const notificationRoutes = Router();

notificationRoutes.get(
  "/",
  IS_USER_AUTH(),
  notificationController.getAllNotifications,
);

notificationRoutes.get(
  "/unread-count",
  IS_USER_AUTH(),
  notificationController.getUnreadCount,
);

notificationRoutes.patch(
  "/mark-all-read",
  IS_USER_AUTH(),
  notificationController.markAllAsRead,
);

notificationRoutes.get(
  "/:notification_id",
  IS_USER_AUTH(),
  notificationController.getNotification,
);

notificationRoutes.patch(
  "/:notification_id/read",
  IS_USER_AUTH(),
  notificationController.markAsRead,
);
