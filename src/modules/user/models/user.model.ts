import { HydratedDocument, model, Model, Schema, Types } from "mongoose";
import { ICountry, ITimestamps } from "../../shared/types";
import { IMedia } from "../../media/models";
import { IAffiliate } from "../../affiliate/models";
export enum UserStatus {
  VERIFIED = "verified",
  NEW = "new",
  BANNED = "banned",
  IN_ACTIVE = "inactive",
}
export enum Gender {
  MALE = "male",
  FEMALE = "female",
  OTHER = "other",
  PREFER_NOT_TO_SAY = "prefer_not_to_say",
}
export type IUser = HydratedDocument<
  {
    first_name: string;
    last_name: string;
    email: string;
    phone_number: string;
    country: string | ICountry;
    is_email_verified: boolean;
    is_phone_verified: boolean;
    status: UserStatus;
    trading_experience?: string;
    mtr_ref?: string;
    date_of_birth?: string;
    gender?: Gender;
    avatar?: Types.ObjectId | IMedia;
    last_activity?: Date | null;
    is_disabled: boolean;
    referred_by?: Types.ObjectId | IAffiliate;
  } & ITimestamps
>;
export interface IUserModel extends Model<IUser> {
  isEmailTaken(email: string): Promise<boolean>;
  isPhoneTaken(phone: string): Promise<boolean>;
}

const UserSchema: Schema = new Schema<IUser>(
  {
    first_name: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    last_name: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    phone_number: {
      type: String,
      unique: true,
      sparse: true,
      required: false,
    },
    country: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    status: {
      type: String,
      enum: Object.values(UserStatus),
      default: UserStatus.NEW,
    },
    trading_experience: {
      type: String,
    },
    mtr_ref: {
      type: String,
      unique: true,
      sparse: true,
      required: false,
    },
    date_of_birth: {
      type: Date,
    },
    avatar: {
      type: Schema.Types.ObjectId,
      ref: "Media",
      default: null,
    },
    gender: {
      type: String,
      enum: Object.values(Gender),
      default: Gender.PREFER_NOT_TO_SAY,
      index: true,
    },
    is_email_verified: {
      type: Boolean,
      default: false,
    },
    is_phone_verified: {
      type: Boolean,
      default: false,
    },
    last_activity: {
      type: Date,
      default: null,
      index: true,
    },
    is_disabled: {
      type: Boolean,
      default: false,
    },
    referred_by: {
      type: Schema.Types.ObjectId,
      ref: "Affiliate",
      default: null,
      index: true,
    },
  },
  {
    timestamps: {
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    toObject: { virtuals: true },
  },
);
UserSchema.statics.isEmailTaken = async function (
  email: string,
  excludeUserId?: string,
): Promise<boolean> {
  const user = await this.findOne({ email, _id: { $ne: excludeUserId } });
  return !!user;
};

UserSchema.statics.isPhoneTaken = async function (
  phone: string,
): Promise<boolean> {
  if (!phone) return false;
  const user = await this.findOne({ phone_number: phone });
  return !!user;
};

const User = model<IUser, IUserModel>("User", UserSchema);

export default User;
