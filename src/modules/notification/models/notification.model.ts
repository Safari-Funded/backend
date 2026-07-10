import { HydratedDocument, model, Schema, Types } from "mongoose";
import { ITimestamps } from "../../shared/types";
import { IUser } from "../../user/models";

export enum NotificationType {
  GENERIC = "generic",
  CHALLENGE = "challenge",
  PAYMENT = "payment",
  PAYOUT = "payout",
  KYC = "kyc",
  AFFILIATE = "affiliate",
  AFFILIATE_PAYOUT = "affiliate-payout",
  ORDER = "order",
}

export type INotification = HydratedDocument<
  {
    user: Types.ObjectId | IUser;
    type: NotificationType;
    title: string;
    message: string;
    is_read: boolean;
    meta?: Record<string, any>;
    read_at?: Date | null;
  } & ITimestamps
>;

const NotificationSchema = new Schema<INotification>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    type: {
      type: String,
      enum: Object.values(NotificationType),
      required: true,
      index: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
    },

    message: {
      type: String,
      required: true,
      trim: true,
    },

    is_read: {
      type: Boolean,
      default: false,
      index: true,
    },

    read_at: {
      type: Date,
      default: null,
    },

    meta: {
      type: Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: {
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    toObject: {
      virtuals: true,
    },
  },
);

const Notification = model<INotification>("Notification", NotificationSchema);

export default Notification;
