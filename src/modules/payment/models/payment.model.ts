import { HydratedDocument, model, Model, Schema, Types } from "mongoose";
import { ITimestamps } from "../../shared/types";
import { IUser } from "../../user/models";

export enum PaymentStatus {
  SUCCESS = "success",
  PENDING = "pending",
  FAILED = "failed",
}

export enum PaymentMethod {
  GIVEAWAY = "giveaway",
  TRANSACTPAY = "transactpay",
  KORAPAY = "korapay",
  MATCH2PAY = "match2pay",
}

export type IPayment = HydratedDocument<
  {
    user: Types.ObjectId | IUser;

    original_amount: number;
    original_amount_usd: number;

    amount: number;
    amount_usd: number;

    exchange_rate: number;
    currency: string;

    amount_discount: number;
    discount_code?: string;

    status: PaymentStatus;
    payment_method: PaymentMethod;
  } & ITimestamps
>;

export interface IPaymentModel extends Model<IPayment> {}

const PaymentSchema = new Schema<IPayment>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    original_amount: {
      type: Number,
      required: true,
      min: 0,
    },

    original_amount_usd: {
      type: Number,
      required: true,
      min: 0,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    amount_usd: {
      type: Number,
      required: true,
      min: 0,
    },

    exchange_rate: {
      type: Number,
      required: true,
      min: 0,
    },

    currency: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      default: "USD",
    },

    amount_discount: {
      type: Number,
      default: 0,
      min: 0,
    },

    discount_code: {
      type: String,
      trim: true,
      default: null,
    },

    status: {
      type: String,
      enum: Object.values(PaymentStatus),
      default: PaymentStatus.PENDING,
      required: true,
      index: true,
    },

    payment_method: {
      type: String,
      enum: Object.values(PaymentMethod),
      required: true,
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

const Payment = model<IPayment, IPaymentModel>("Payment", PaymentSchema);

export default Payment;
