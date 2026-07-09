import { HydratedDocument, model, Model, Schema } from "mongoose";
import { ITimestamps } from "../../../shared/types";
import { AdminPermissionKey } from "../types";

export type IRole = HydratedDocument<
  {
    name: string;
    description?: string;
    permissions: AdminPermissionKey[];
    is_disabled: boolean;
  } & ITimestamps
>;

export interface IRoleModel extends Model<IRole> {
  isNameTaken(name: string, excludeRoleId?: string): Promise<boolean>;
}

const RoleSchema = new Schema<IRole>(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: null,
    },
    permissions: {
      type: [String],
      default: [],
    },
    is_disabled: {
      type: Boolean,
      default: false,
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

RoleSchema.statics.isNameTaken = async function (
  name: string,
  excludeRoleId?: string,
): Promise<boolean> {
  const role = await this.findOne({
    name: {
      $regex: `^${name}$`,
      $options: "i",
    },
    _id: {
      $ne: excludeRoleId,
    },
  });

  return !!role;
};

const Role = model<IRole, IRoleModel>("Role", RoleSchema);

export default Role;
