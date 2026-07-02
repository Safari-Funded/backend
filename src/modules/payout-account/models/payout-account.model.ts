import { HydratedDocument, model, Model, Schema, Types } from "mongoose";
import { ITimestamps } from "../../shared/types";
import { IUser } from "../../user/models";

export enum PayoutAccountType {
  BANK = "bank",
  CRYPTO = "crypto",
}

export enum CryptoNetwork {
  TRC20 = "TRC20",
  ERC20 = "ERC20",
}

export enum CryptoCurrency {
  USDT = "USDT",
  USDC = "USDC",
  BTC = "BTC",
  ETH = "ETH",
}

export type IUserPayoutAccount = HydratedDocument<
  {
    user: Types.ObjectId | IUser;
    type: PayoutAccountType;
    is_default: boolean;

    bank?: {
      bank_name: string;
      bank_code?: string;
      account_number: string;
      account_name: string;
      currency: string;
      iban?: string;
      swift_code?: string;
      routing_number?: string;
    };

    crypto?: {
      currency: CryptoCurrency;
      network: CryptoNetwork;
      wallet_address: string;
    };
  } & ITimestamps
>;

export interface IUserPayoutAccountModel extends Model<IUserPayoutAccount> {}

const UserPayoutAccountSchema = new Schema<IUserPayoutAccount>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    type: {
      type: String,
      enum: Object.values(PayoutAccountType),
      required: true,
      index: true,
    },

    is_default: {
      type: Boolean,
      default: false,
      index: true,
    },
    bank: {
      bank_name: {
        type: String,
        trim: true,
        required: function () {
          return this.type === PayoutAccountType.BANK;
        },
      },

      bank_code: {
        type: String,
        trim: true,
      },

      account_number: {
        type: String,
        trim: true,
        required: function () {
          return this.type === PayoutAccountType.BANK;
        },
      },

      account_name: {
        type: String,
        trim: true,
        required: function () {
          return this.type === PayoutAccountType.BANK;
        },
      },

      currency: {
        type: String,
        trim: true,
        required: function () {
          return this.type === PayoutAccountType.BANK;
        },
      },

      iban: { type: String, trim: true },
      swift_code: { type: String, trim: true },
      routing_number: { type: String, trim: true },
    },

    crypto: {
      currency: {
        type: String,
        enum: Object.values(CryptoCurrency),
      },

      network: {
        type: String,
        enum: Object.values(CryptoNetwork),
        required: function () {
          return this.type === PayoutAccountType.CRYPTO;
        },
      },

      wallet_address: {
        type: String,
        trim: true,
        required: function () {
          return this.type === PayoutAccountType.CRYPTO;
        },
      },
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

UserPayoutAccountSchema.index({ user: 1, is_default: 1 });
UserPayoutAccountSchema.index({ user: 1, type: 1 });

const UserPayoutAccount = model<IUserPayoutAccount, IUserPayoutAccountModel>(
  "UserPayoutAccount",
  UserPayoutAccountSchema,
);

export default UserPayoutAccount;
