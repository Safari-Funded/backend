import { HydratedDocument, model, Model, Schema, Types } from "mongoose";
import { ITimestamps } from "../../shared/types";
import { IUser } from "../../user/models";

export enum AffiliateStatus {
  ACTIVE = "active",
  INACTIVE = "inactive",
  SUSPENDED = "suspended",
}

export type IAffiliate = HydratedDocument<
  {
    user: Types.ObjectId | IUser;
    code: string;
    balance: number;
    status: AffiliateStatus;
  } & ITimestamps
>;

export interface IAffiliateModel extends Model<IAffiliate> {
  isCodeTaken(code: string, excludeId?: string): Promise<boolean>;
}

const AffiliateSchema: Schema = new Schema<IAffiliate>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },

    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },

    balance: {
      type: Number,
      default: 0,
      min: 0,
    },

    status: {
      type: String,
      enum: Object.values(AffiliateStatus),
      default: AffiliateStatus.ACTIVE,
      index: true,
    },
  },
  {
    timestamps: {
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
  },
);

AffiliateSchema.statics.isCodeTaken = async function (
  code: string,
  excludeId?: string,
): Promise<boolean> {
  const affiliate = await this.findOne({
    code: code.toUpperCase(),
    _id: { $ne: excludeId },
  });

  return !!affiliate;
};

const Affiliate = model<IAffiliate, IAffiliateModel>(
  "Affiliate",
  AffiliateSchema,
);

export default Affiliate;
