import { ClientSession, QueryFilter, UpdateQuery } from "mongoose";
import httpStatus from "http-status";

import {
  ApplicationError,
  PaginatedResult,
  PaginationOptions,
  usePaginate,
} from "../../handlers";

import Notification, {
  INotification,
  NotificationType,
} from "./models/notification.model";

interface RecordNotificationParams {
  user: string;
  type: NotificationType;
  title: string;
  message: string;
  meta?: Record<string, any>;
  broadcast?: boolean;
}

export class NotificationService {
  async getAllNotifications(
    filters: QueryFilter<INotification>,
    options: PaginationOptions,
  ): Promise<PaginatedResult<INotification>> {
    try {
      return await usePaginate<INotification>({
        model: Notification,
        filters,
        options,
      });
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;
      throw new Error(error?.message || "An unexpected error occurred.");
    }
  }

  async getNotification(
    filter: QueryFilter<INotification>,
  ): Promise<INotification | null> {
    return Notification.findOne(filter);
  }

  async createNotification(
    payload: RecordNotificationParams,
    session?: ClientSession,
  ): Promise<INotification> {
    const [notification] = await Notification.create([payload], {
      session,
    });

    return notification;
  }

  async updateNotification(
    filter: QueryFilter<INotification>,
    update: UpdateQuery<INotification>,
    session?: ClientSession,
  ): Promise<INotification> {
    try {
      const notification = await Notification.findOneAndUpdate(filter, update, {
        returnDocument: "after",
        session,
      });

      if (!notification) {
        throw new ApplicationError(
          "Notification not found for update",
          httpStatus.NOT_FOUND,
        );
      }

      return notification;
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;
      throw new Error(error?.message || "An unexpected error occurred.");
    }
  }

  async markAsRead(
    notificationId: string,
    session?: ClientSession,
  ): Promise<INotification> {
    return this.updateNotification(
      { _id: notificationId },
      {
        $set: {
          is_read: true,
          read_at: new Date(),
        },
      },
      session,
    );
  }

  async markAllAsRead(userId: string, session?: ClientSession): Promise<void> {
    await Notification.updateMany(
      {
        user: userId,
        is_read: false,
      },
      {
        $set: {
          is_read: true,
          read_at: new Date(),
        },
      },
      { session },
    );
  }

  async getUnreadCount(userId: string): Promise<number> {
    return Notification.countDocuments({
      user: userId,
      is_read: false,
    });
  }

  recordNotification(payload: RecordNotificationParams): void {
    void this.createNotification(payload).catch((error) => {
      console.error("Failed to record notification:", error);
    });
  }
}

export default new NotificationService();
