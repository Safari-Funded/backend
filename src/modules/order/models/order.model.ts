import { HydratedDocument, model, Model, Schema, Types } from "mongoose";
import { ITimestamps } from "../../shared/types";
import { IUser } from "../../user/models";
import { IChallengeType } from "../../challenge/models";
import { IPayment } from "../../payment/models";
import { ChallengeGroup, ChallengePhases } from "../../challenge/types";
import { AccountSizes } from "../../challenge/constants";

export enum OrderStatus {
  PENDING = "pending",
  PAID = "paid",
  ACTIVE = "active",
  FAILED = "failed",
  CANCELLED = "cancelled",
}

export type IOrder = HydratedDocument<
  {
    user: Types.ObjectId | IUser;
    challenge_type: Types.ObjectId | IChallengeType;
    payment: Types.ObjectId | IPayment;
    group: ChallengeGroup;
    account_size: AccountSizes;
    status: OrderStatus;
    current_phase: ChallengePhases;
    metadata?: {
      challenge_name?: string;
      fee?: number;
      currency?: string;
    };
  } & ITimestamps
>;

export interface IOrderModel extends Model<IOrder> {}

const OrderSchema = new Schema<IOrder>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    challenge_type: {
      type: Schema.Types.ObjectId,
      ref: "ChallengeType",
      required: true,
      index: true,
    },

    payment: {
      type: Schema.Types.ObjectId,
      ref: "Payment",
      required: true,
      index: true,
    },

    group: {
      type: String,
      enum: Object.values(ChallengeGroup),
      required: true,
      index: true,
    },

    account_size: {
      type: Number,
      required: true,
      index: true,
    },

    status: {
      type: String,
      enum: Object.values(OrderStatus),
      default: OrderStatus.PENDING,
      index: true,
    },

    current_phase: {
      type: String,
      enum: Object.values(ChallengePhases),
      default: ChallengePhases.PHASE_1,
    },

    metadata: {
      challenge_name: { type: String },
      fee: { type: Number },
      currency: { type: String },
    },
  },
  {
    timestamps: {
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    toJSON: {
      virtuals: true,
      versionKey: false,
    },
    toObject: {
      virtuals: true,
    },
  },
);

const Order = model<IOrder, IOrderModel>("Order", OrderSchema);

export default Order;
