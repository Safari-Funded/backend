import { HydratedDocument, model, Model, Schema, Types } from "mongoose";
import { ITimestamps } from "../../shared/types";
import { IChallengeType } from "../../challenge/models";
import { IOrder } from "../../order/models";
import { ChallengePhases } from "../../challenge/types";
import { IUser } from "../../user/models";

export enum ChallengeAccountStatus {
  ACTIVE = "active",
  BREACHED = "breached",
  CLOSED = "closed",
  PASSED = "passed",
}

const ChallengeTargetsSchema = new Schema(
  {
    max_daily_loss: { type: Number, required: true },
    max_loss: { type: Number, required: true },
    profit_target: { type: Number, required: true },
    max_daily_loss_equity_level: { type: Number, required: true },
    max_loss_equity_level: { type: Number, required: true },
    profit_target_equity_level: { type: Number, required: true },
  },
  { _id: false },
);

const ChallengeProgressSchema = new Schema(
  {
    days_traded: { type: Number, default: 0 },
    active_days: { type: Number, default: 0 },

    profit: { type: Number, default: null },

    max_daily_loss: {
      current: { type: Number, default: 0 },
      target: { type: Number },
    },

    max_loss: {
      current: { type: Number, default: 0 },
      target: { type: Number },
    },

    profit_target: {
      current: { type: Number, default: 0 },
      target: { type: Number },
    },
  },
  { _id: false },
);

const ChallengePhaseHistorySchema = new Schema(
  {
    phase: {
      type: String,
      enum: Object.values(ChallengePhases),
      required: true,
    },

    target: {
      type: Number,
      required: true,
    },

    achieved: {
      type: Number,
      required: true,
    },
    days_traded: {
      type: Number,
      required: true,
    },

    status: {
      type: String,
      enum: Object.values(ChallengeAccountStatus),
      required: true,
    },

    completed_at: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    _id: false,
  },
);

export interface IChallengeAccount extends HydratedDocument<
  {
    user: Types.ObjectId | IUser;

    challenge_type: Types.ObjectId | IChallengeType;
    order: Types.ObjectId | IOrder;

    mtr_uuid: string;
    login: number;

    provider: "matchtrade" | "exness";
    exness_account?: Types.ObjectId | null;
    day_start_equity?: number | null;
    day_start_date?: string | null; // YYYY-MM-DD (UTC)
    drawdown_alerts_sent: string[];

    phase: ChallengePhases;
    status: ChallengeAccountStatus;

    days_traded: number;

    starting_balance: number;
    balance: number;
    equity: number;

    end_of_day_balance_snapshot: number;
    is_ready_for_evaluation: boolean;

    last_synced_at?: Date | null;
    breached_at?: Date | null;
    breached_reason?: string;
    funded_at?: Date | null;

    challenge_targets: {
      max_daily_loss: number;
      max_loss: number;
      profit_target: number;

      max_daily_loss_equity_level: number;
      max_loss_equity_level: number;
      profit_target_equity_level: number;
    };

    challenge_progress?: {
      days_traded?: number;
      active_days?: number;

      profit?: number | null;

      max_daily_loss?: {
        current?: number;
        target?: number;
      };

      max_loss?: {
        current?: number;
        target?: number;
      };

      profit_target?: {
        current?: number;
        target?: number;
      };
    } | null;
    phase_history: {
      phase: ChallengePhases;
      target: number;
      achieved: number;
      days_traded: number;
      status: ChallengeAccountStatus;
      completed_at: Date;
    }[];
  } & ITimestamps & {
      last_payout_date?: Date | null;
    }
> {}

export interface IChallengeAccountModel extends Model<IChallengeAccount> {}

const ChallengeAccountSchema = new Schema<IChallengeAccount>(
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

    order: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      unique: true,
      index: true,
    },

    mtr_uuid: {
      type: String,
      required: true,
      index: true,
    },

    login: {
      type: Number,
      required: true,
      index: true,
    },

    provider: {
      type: String,
      enum: ["matchtrade", "exness"],
      default: "matchtrade",
      index: true,
    },
    exness_account: {
      type: Schema.Types.ObjectId,
      ref: "ExnessAccount",
      default: null,
    },
    day_start_equity: { type: Number, default: null },
    day_start_date: { type: String, default: null },
    drawdown_alerts_sent: { type: [String], default: [] },

    phase: {
      type: String,
      enum: Object.values(ChallengePhases),
      default: ChallengePhases.PHASE_1,
      index: true,
    },

    status: {
      type: String,
      enum: Object.values(ChallengeAccountStatus),
      default: ChallengeAccountStatus.ACTIVE,
      index: true,
    },

    days_traded: {
      type: Number,
      default: 0,
    },

    starting_balance: {
      type: Number,
      required: true,
    },

    balance: {
      type: Number,
      required: true,
    },

    equity: {
      type: Number,
      required: true,
    },

    end_of_day_balance_snapshot: {
      type: Number,
      default: 0,
    },

    is_ready_for_evaluation: {
      type: Boolean,
      default: false,
    },

    last_synced_at: {
      type: Date,
      index: true,
      default: null,
    },
    breached_at: {
      type: Date,
      index: true,
      default: null,
    },
    breached_reason: {
      type: String,
      default: null,
    },
    funded_at: {
      type: Date,
      index: true,
      default: null,
    },

    challenge_targets: {
      type: ChallengeTargetsSchema,
      required: true,
    },

    challenge_progress: {
      type: ChallengeProgressSchema,
      default: null,
    },
    phase_history: {
      type: [ChallengePhaseHistorySchema],
      default: [],
    },
  },
  {
    timestamps: {
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    toJSON: { virtuals: true, versionKey: false },
    toObject: { virtuals: true },
  },
);

const ChallengeAccount = model<IChallengeAccount, IChallengeAccountModel>(
  "ChallengeAccount",
  ChallengeAccountSchema,
);

export default ChallengeAccount;
