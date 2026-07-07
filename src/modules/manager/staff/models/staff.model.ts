import { HydratedDocument, model, Model, Schema, Types } from "mongoose";
import { ITimestamps } from "../../../shared/types";
import { IRole } from "./role.model";

export enum ManagerStatus {
  ACTIVE = "active",
  BANNED = "banned",
  INACTIVE = "inactive",
}

export type IManager = HydratedDocument<
  {
    first_name: string;
    last_name: string;
    email: string;
    status: ManagerStatus;
    is_disabled: boolean;
    role: Types.ObjectId | IRole;
    last_activity?: Date | null;
  } & ITimestamps
>;

export interface IManagerModel extends Model<IManager> {
  isEmailTaken(email: string, excludeManagerId?: string): Promise<boolean>;
}

const ManagerSchema = new Schema<IManager>(
  {
    first_name: {
      type: String,
      required: true,
      trim: true,
    },
    last_name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    status: {
      type: String,
      enum: Object.values(ManagerStatus),
      default: ManagerStatus.ACTIVE,
    },
    is_disabled: {
      type: Boolean,
      default: false,
    },
    role: {
      type: Schema.Types.ObjectId,
      ref: "Role",
      required: true,
    },
    last_activity: {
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

ManagerSchema.statics.isEmailTaken = async function (
  email: string,
  excludeManagerId?: string,
): Promise<boolean> {
  const manager = await this.findOne({
    email,
    _id: { $ne: excludeManagerId },
  });

  return !!manager;
};

const Manager = model<IManager, IManagerModel>("Manager", ManagerSchema);

export default Manager;
