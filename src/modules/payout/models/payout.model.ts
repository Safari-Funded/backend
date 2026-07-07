import { HydratedDocument, model, Model, Schema, Types } from "mongoose";
import { ITimestamps } from "../../shared/types";
import { IUser } from "../../user/models";
import { IChallengeAccount } from "../../challenge/models";
import { IUserPayoutAccount } from "../../payout-account/models";

export enum PayoutStatus {
  PENDING = "pending",
  APPROVED = "approved",
  PROCESSING = "processing",
  COMPLETED = "completed",
  FAILED = "failed",
  REJECTED = "rejected",
}

export interface IPayout extends HydratedDocument<
  {
    user: Types.ObjectId | IUser;
    payout_account: Types.ObjectId | IUserPayoutAccount;
    challenge_account: Types.ObjectId | IChallengeAccount;
    gross_profit: number;
    profit_split: number;
    platform_share: number;
    user_share: number;
    payout_amount: number;
    currency: string;
    status: PayoutStatus;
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
  } & ITimestamps
> {}

export interface IPayoutModel extends Model<IPayout> {}

const PayoutSchema = new Schema<IPayout>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    payout_account: {
      type: Schema.Types.ObjectId,
      ref: "UserPayoutAccount",
      required: true,
      index: true,
    },
    challenge_account: {
      type: Schema.Types.ObjectId,
      ref: "ChallengeAccount",
      required: true,
      index: true,
    },
    gross_profit: {
      type: Number,
      required: true,
    },
    profit_split: {
      type: Number,
      required: true,
    },
    platform_share: {
      type: Number,
      required: true,
    },
    user_share: {
      type: Number,
      required: true,
    },
    payout_amount: {
      type: Number,
      required: true,
    },
    currency: {
      type: String,
      required: true,
      default: "USD",
    },
    status: {
      type: String,
      enum: Object.values(PayoutStatus),
      default: PayoutStatus.PENDING,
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
const Payout = model<IPayout, IPayoutModel>("Payout", PayoutSchema);

export default Payout;
