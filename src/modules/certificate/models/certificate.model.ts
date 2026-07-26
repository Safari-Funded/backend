import { HydratedDocument, model, Model, Schema, Types } from "mongoose";
import { ITimestamps } from "../../shared/types";
import { IUser } from "../../user/models";
import { IChallengeAccount } from "../../challenge/models";
import { IPayout } from "../../payout/models";

export enum CertificateType {
  PASS_PHASE_1 = "pass_phase_1",
  PASS_PHASE_2 = "pass_phase_2",
  FUNDED = "funded",
  PAYOUT = "payout",
}

export type ICertificate = HydratedDocument<
  {
    user: Types.ObjectId | IUser;
    challenge_account: Types.ObjectId | IChallengeAccount;
    payout?: Types.ObjectId | IPayout | null;
    type: CertificateType;
    issued_at: Date;
  } & ITimestamps
>;

export interface ICertificateModel extends Model<ICertificate> {}

const CertificateSchema = new Schema<ICertificate>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    challenge_account: {
      type: Schema.Types.ObjectId,
      ref: "ChallengeAccount",
      required: true,
      index: true,
    },

    payout: {
      type: Schema.Types.ObjectId,
      ref: "Payout",
      default: null,
      index: true,
    },

    type: {
      type: String,
      enum: Object.values(CertificateType),
      required: true,
      index: true,
    },

    issued_at: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: {
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    toObject: {
      virtuals: true,
    },
    toJSON: {
      virtuals: true,
    },
  },
);

const Certificate = model<ICertificate, ICertificateModel>(
  "Certificate",
  CertificateSchema,
);

export default Certificate;
