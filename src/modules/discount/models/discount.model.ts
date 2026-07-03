import { HydratedDocument, model, Model, Schema, Types } from "mongoose";
import { ITimestamps } from "../../shared/types";
import { IChallengeType } from "../../challenge/models";
import { ACCOUNT_SIZES, AccountSizes } from "../../challenge/constants";

export enum DiscountType {
  PERCENTAGE = "percentage",
  FIXED = "fixed",
}

export enum DiscountStatus {
  ACTIVE = "active",
  INACTIVE = "inactive",
}

export type IDiscount = HydratedDocument<
  {
    name: string;
    code: string;

    type: DiscountType;
    value: number;

    max_discount_amount?: number;
    minimum_order_amount?: number;

    challenge_types: (Types.ObjectId | IChallengeType)[];
    account_sizes: AccountSizes[];

    usage_limit?: number;
    redeemed_count: number;

    starts_at?: Date;
    expires_at?: Date;

    status: DiscountStatus;
  } & ITimestamps
>;

export interface IDiscountModel extends Model<IDiscount> {}

const DiscountSchema = new Schema<IDiscount>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      unique: true,
      index: true,
    },

    type: {
      type: String,
      enum: Object.values(DiscountType),
      required: true,
    },

    value: {
      type: Number,
      required: true,
      min: 0,
    },

    max_discount_amount: {
      type: Number,
      min: 0,
    },

    minimum_order_amount: {
      type: Number,
      default: 0,
      min: 0,
    },

    challenge_types: [
      {
        type: Schema.Types.ObjectId,
        ref: "ChallengeType",
      },
    ],

    account_sizes: [
      {
        type: Number,
        enum: Object.values(ACCOUNT_SIZES),
      },
    ],

    usage_limit: {
      type: Number,
      min: 1,
    },

    redeemed_count: {
      type: Number,
      default: 0,
      min: 0,
    },

    starts_at: {
      type: Date,
    },

    expires_at: {
      type: Date,
    },

    status: {
      type: String,
      enum: Object.values(DiscountStatus),
      default: DiscountStatus.ACTIVE,
      required: true,
      index: true,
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

const Discount = model<IDiscount, IDiscountModel>("Discount", DiscountSchema);

export default Discount;
