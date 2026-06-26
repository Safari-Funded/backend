import { HydratedDocument, model, Model, Schema, Types } from "mongoose";
import { ITimestamps } from "../../shared/types";
import { IUser } from "../../user/models";

export type IUserAuth = HydratedDocument<
  {
    user: Types.ObjectId | IUser;
    password: string;
    access_token_hash?: string | null;
    refresh_token_hash?: string | null;
    access_token_expires?: Date | null;
    refresh_token_expires?: Date | null;
  } & ITimestamps
>;

export interface IUserAuthModel extends Model<IUserAuth> {}
const UserAuthSchema = new Schema<IUserAuth>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    password: {
      type: String,
      required: true,
    },
    access_token_hash: {
      type: String,
      default: null,
    },
    refresh_token_hash: {
      type: String,
      default: null,
    },
    access_token_expires: {
      type: Date,
      default: null,
      index: true,
    },
    refresh_token_expires: {
      type: Date,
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
    toJSON: { virtuals: true },
  },
);

const UserAuth = model<IUserAuth, IUserAuthModel>("UserAuth", UserAuthSchema);

export default UserAuth;
