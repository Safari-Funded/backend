import { HydratedDocument, model, Model, Schema, Types } from "mongoose";
import { ITimestamps } from "../../shared/types";
import { IUser } from "../../user/models";
import { IMedia } from "../../media/models";

export enum KycType {
  GOVERNMENT_ID = "government_id",
  PROOF_OF_ADDRESS = "proof_of_address",
  LIVENESS = "liveness_check",
}

export enum KycStatus {
  PENDING = "pending",
  UNDER_REVIEW = "under_review",
  APPROVED = "approved",
  REJECTED = "rejected",
}

export type IUserKyc = HydratedDocument<
  {
    user: Types.ObjectId | IUser;
    type: KycType;
    media: Types.ObjectId | IMedia;
    status: KycStatus;
    note?: string;
  } & ITimestamps
>;

export interface IUserKycModel extends Model<IUserKyc> {}

const UserKycSchema = new Schema<IUserKyc>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    type: {
      type: String,
      enum: Object.values(KycType),
      required: true,
      index: true,
    },

    media: {
      type: Schema.Types.ObjectId,
      ref: "Media",
      required: true,
    },

    status: {
      type: String,
      enum: Object.values(KycStatus),
      default: KycStatus.PENDING,
      index: true,
    },

    note: {
      type: String,
      trim: true,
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

UserKycSchema.index(
  {
    user: 1,
    type: 1,
  },
  {
    unique: true,
  },
);

const UserKyc = model<IUserKyc, IUserKycModel>("UserKyc", UserKycSchema);

export default UserKyc;
