import { HydratedDocument, model, Model, Schema, Types } from "mongoose";
import { ITimestamps } from "../../shared/types";
import { IUser } from "../../user/models";
import { IAffiliate } from "../../affiliate/models";
import { IUserPayoutAccount } from "../../payout-account/models";

export enum AffiliatePayoutStatus {
  PENDING = "pending",
  APPROVED = "approved",
  PROCESSING = "processing",
  COMPLETED = "completed",
  REJECTED = "rejected",
  FAILED = "failed",
}

export interface IAffiliatePayout extends HydratedDocument<
  {
    user: Types.ObjectId | IUser;
    affiliate: Types.ObjectId | IAffiliate;
    payout_account: Types.ObjectId | IUserPayoutAccount;

    amount: number;
    currency: string;

    status: AffiliatePayoutStatus;

    payout_account_snapshot: {
      type: string;
      bank?: {
        bank_name: string;
        account_number: string;
        account_name: string;
        currency: string;
      };
      crypto?: {
        currency: string;
        network: string;
        wallet_address: string;
      };
    };

    transaction_reference?: string | null;
    approved_at?: Date | null;
    processed_at?: Date | null;
    failure_reason?: string | null;
    notes?: string | null;
  } & ITimestamps
> {}

export interface IAffiliatePayoutModel extends Model<IAffiliatePayout> {}

const AffiliatePayoutSchema = new Schema<IAffiliatePayout>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    affiliate: {
      type: Schema.Types.ObjectId,
      ref: "Affiliate",
      required: true,
      index: true,
    },

    payout_account: {
      type: Schema.Types.ObjectId,
      ref: "UserPayoutAccount",
      required: true,
      index: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    currency: {
      type: String,
      required: true,
      default: "USD",
    },

    status: {
      type: String,
      enum: Object.values(AffiliatePayoutStatus),
      default: AffiliatePayoutStatus.PENDING,
      index: true,
    },

    payout_account_snapshot: {
      type: {
        type: String,
        required: true,
      },

      bank: {
        bank_name: String,
        account_number: String,
        account_name: String,
        currency: String,
      },

      crypto: {
        currency: String,
        network: String,
        wallet_address: String,
      },
    },

    transaction_reference: {
      type: String,
      default: null,
      index: true,
    },

    approved_at: {
      type: Date,
      default: null,
    },

    processed_at: {
      type: Date,
      default: null,
    },

    failure_reason: {
      type: String,
      default: null,
    },

    notes: {
      type: String,
      default: null,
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

const AffiliatePayout = model<IAffiliatePayout, IAffiliatePayoutModel>(
  "AffiliatePayout",
  AffiliatePayoutSchema,
);

export default AffiliatePayout;
