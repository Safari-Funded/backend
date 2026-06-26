import { HydratedDocument, model, Model, Schema, Types } from "mongoose";
import { ITimestamps } from "../../shared/types";
import { IUser } from "../../user/models";

export enum OtpPurpose {
  EMAIL_VERIFICATION = "email verification",
  PASSWORD_RESET = "password reset",
}

export type IOTP = HydratedDocument<
  {
    user: Types.ObjectId | IUser;
    code: number;
    expires_at: Date;
    purpose: OtpPurpose;
  } & ITimestamps
>;

export interface IOTPModel extends Model<IOTP> {}

const OTPSchema = new Schema<IOTP>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    code: {
      type: Number,
      required: true,
      index: true,
    },

    purpose: {
      type: String,
      enum: Object.values(OtpPurpose),
      required: true,
      default: OtpPurpose.EMAIL_VERIFICATION,
      index: true,
    },

    expires_at: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 15 * 60 * 1000),
    },
  },
  {
    timestamps: {
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    toObject: { virtuals: true },
    toJSON: { virtuals: true },
  },
);

OTPSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

const OTP = model<IOTP, IOTPModel>("OTP", OTPSchema);

export default OTP;
