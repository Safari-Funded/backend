import { HydratedDocument, model, Model, Schema } from "mongoose";
import { ITimestamps } from "../../shared/types";
import { ACCOUNT_SIZES, AccountSizes } from "../constants";
import { ChallengePhases, ChallengeGroup } from "../types";

export type IChallengeType = HydratedDocument<
  {
    name: string;
    description?: string;
    group: ChallengeGroup;
    phase_count: number;

    phases: {
      phase: ChallengePhases;
      daily_drawdown: number;
      max_drawdown: number;
      profit_target: number;
      min_trading_days: number;
    }[];

    profit_split: number;
    withdrawal_cycle: number;

    price_config: {
      account_size: AccountSizes;
      fee: number;
    }[];

    is_active: boolean;
  } & ITimestamps
>;

export interface IChallengeTypeModel extends Model<IChallengeType> {}

const PhaseSchema = new Schema(
  {
    phase: {
      type: String,
      enum: Object.values(ChallengePhases),
      required: true,
    },

    daily_drawdown: {
      type: Number,
      required: true,
      min: 0,
    },

    max_drawdown: {
      type: Number,
      required: true,
      min: 0,
    },

    profit_target: {
      type: Number,
      required: true,
      min: 0,
    },

    min_trading_days: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false },
);

const PriceConfigSchema = new Schema(
  {
    account_size: {
      type: Number,
      enum: Object.values(ACCOUNT_SIZES),
      required: true,
    },

    fee: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false },
);

const ChallengeTypeSchema = new Schema<IChallengeType>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      unique: true,
    },

    description: {
      type: String,
      trim: true,
      default: null,
    },

    group: {
      type: String,
      enum: Object.values(ChallengeGroup),
      required: true,
      index: true,
    },

    phase_count: {
      type: Number,
      required: true,
      min: 1,
    },

    phases: {
      type: [PhaseSchema],
      required: true,
      validate: {
        validator(phases: IChallengeType["phases"]) {
          return phases.length > 0;
        },
        message: "At least one phase is required",
      },
    },

    profit_split: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },

    withdrawal_cycle: {
      type: Number,
      required: true,
      min: 1,
    },

    price_config: {
      type: [PriceConfigSchema],
      required: true,
      default: [],
    },

    is_active: {
      type: Boolean,
      default: true,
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

const ChallengeType = model<IChallengeType, IChallengeTypeModel>(
  "ChallengeType",
  ChallengeTypeSchema,
);

export default ChallengeType;
