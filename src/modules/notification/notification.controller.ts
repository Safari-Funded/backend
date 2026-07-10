import { Response } from "express";
import httpStatus from "http-status";
import z from "zod";

import { UserRequest } from "../../middlewares";
import {
  ApplicationError,
  paginationSchema,
  sendError,
  sendSuccess,
  useAsyncHandler,
} from "../../handlers";
import { objectIdSchema } from "../../helpers";

import notificationService from "./notification.service";
import { INotification } from "./models/notification.model";
import { QueryFilter } from "mongoose";

export class NotificationController {
  getAllNotifications = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      try {
        const query = paginationSchema.parse(req.query);

        const filters: QueryFilter<INotification> = {
          user: req.user!._id,
        };

        const notifications = await notificationService.getAllNotifications(
          filters,
          {
            ...query,
            sort: {
              created_at: -1,
            },
          },
        );

        return sendSuccess({
          res,
          message: "Notifications fetched successfully",
          data: notifications,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );

  getUnreadCount = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      const count = await notificationService.getUnreadCount(
        String(req.user!._id),
      );

      return sendSuccess({
        res,
        message: "Unread notification count fetched successfully",
        data: {
          unread_count: count,
        },
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });

  getNotification = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      const { notification_id } = z
        .object({
          notification_id: objectIdSchema,
        })
        .parse(req.params);

      const notification = await notificationService.getNotification({
        _id: notification_id,
        user: req.user!._id,
      });

      if (!notification) {
        throw new ApplicationError(
          "Notification not found",
          httpStatus.NOT_FOUND,
        );
      }

      return sendSuccess({
        res,
        message: "Notification fetched successfully",
        data: notification,
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });

  markAsRead = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      const { notification_id } = z
        .object({
          notification_id: objectIdSchema,
        })
        .parse(req.params);

      const notification = await notificationService.getNotification({
        _id: notification_id,
        user: req.user!._id,
        is_read: false,
      });

      if (!notification) {
        throw new ApplicationError(
          "Notification not found or already read",
          httpStatus.NOT_FOUND,
        );
      }

      const updated = await notificationService.markAsRead(notification_id);

      return sendSuccess({
        res,
        message: "Notification marked as read",
        data: updated,
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });

  markAllAsRead = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      await notificationService.markAllAsRead(String(req.user!._id));

      return sendSuccess({
        res,
        message: "All notifications marked as read",
        data: {},
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });
}

export default new NotificationController();
