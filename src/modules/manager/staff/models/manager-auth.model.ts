import { HydratedDocument, model, Model, Schema, Types } from "mongoose";
import { ITimestamps } from "../../../shared/types";
import { IManager } from "../../staff/models";

export type IManagerAuth = HydratedDocument<
  {
    manager: Types.ObjectId | IManager;
    password: string;
    access_token_hash?: string | null;
    refresh_token_hash?: string | null;
    access_token_expires?: Date | null;
    refresh_token_expires?: Date | null;
  } & ITimestamps
>;

export interface IManagerAuthModel extends Model<IManagerAuth> {}

const ManagerAuthSchema = new Schema<IManagerAuth>(
  {
    manager: {
      type: Schema.Types.ObjectId,
      ref: "Manager",
      required: true,
      index: true,
    },
    password: {
      type: String,
      required: true,
      select: false,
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
    toObject: {
      virtuals: true,
    },
    toJSON: {
      virtuals: true,
    },
  },
);

const ManagerAuth = model<IManagerAuth, IManagerAuthModel>(
  "ManagerAuth",
  ManagerAuthSchema,
);

export default ManagerAuth;
