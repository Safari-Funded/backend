import { ClientSession, QueryFilter, UpdateQuery } from "mongoose";
import Manager from "./models/staff.model";
import { IManager, IRole } from "./models";
import {
  ApplicationError,
  PaginatedResult,
  PaginationOptions,
  usePaginate,
} from "../../../handlers";
import httpStatus from "http-status";
import Role from "./models/role.model";

export class StaffService {
  async createStaff(
    payload: Partial<IManager>,
    session?: ClientSession,
  ): Promise<IManager> {
    try {
      const [staff] = await Manager.create([payload], {
        session,
      });

      return staff;
    } catch (error: any) {
      throw new Error(error?.message || "Failed to create staff.");
    }
  }

  async getStaff(filter: QueryFilter<IManager>): Promise<IManager | null> {
    return Manager.findOne(filter).populate("role");
  }

  async updateStaff(
    filter: QueryFilter<IManager>,
    update: UpdateQuery<IManager>,
    session?: ClientSession,
  ): Promise<IManager> {
    try {
      const staff = await Manager.findOneAndUpdate(filter, update, {
        returnDocument: "after",
        session,
      }).populate("role");

      if (!staff) {
        throw new ApplicationError("Staff not found", httpStatus.NOT_FOUND);
      }

      return staff;
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;

      throw new Error(error?.message || "Failed to update staff.");
    }
  }

  async deleteStaff(
    filter: QueryFilter<IManager>,
    session?: ClientSession,
  ): Promise<IManager> {
    try {
      const staff = await Manager.findOneAndDelete(filter, {
        session,
      });

      if (!staff) {
        throw new ApplicationError("Staff not found", httpStatus.NOT_FOUND);
      }

      return staff;
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;

      throw new Error(error?.message || "Failed to delete staff.");
    }
  }

  async getStaffs(
    filters: QueryFilter<IManager>,
    options: PaginationOptions,
  ): Promise<PaginatedResult<IManager>> {
    try {
      return await usePaginate<IManager>({
        model: Manager,
        filters,
        options: {
          ...options,
          populate: [
            {
              path: "role",
            },
          ],
        },
      });
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;

      throw new Error(error?.message || "An unexpected error occurred.");
    }
  }
  async createRole(
    payload: Partial<IRole>,
    session?: ClientSession,
  ): Promise<IRole> {
    try {
      const [role] = await Role.create([payload], {
        session,
      });

      return role;
    } catch (error: any) {
      throw new Error(error?.message || "Failed to create role.");
    }
  }
  async getRole(filter: QueryFilter<IRole>): Promise<IRole | null> {
    return Role.findOne(filter);
  }

  async updateRole(
    filter: QueryFilter<IRole>,

    update: UpdateQuery<IRole>,

    session?: ClientSession,
  ): Promise<IRole> {
    try {
      const role = await Role.findOneAndUpdate(filter, update, {
        returnDocument: "after",

        session,
      });

      if (!role) {
        throw new ApplicationError(
          "Role not found",

          httpStatus.NOT_FOUND,
        );
      }

      return role;
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;

      throw new Error(error?.message || "Failed to update role.");
    }
  }

  async deleteRole(
    filter: QueryFilter<IRole>,

    session?: ClientSession,
  ): Promise<IRole> {
    try {
      const role = await Role.findOneAndDelete(filter, {
        session,
      });

      if (!role) {
        throw new ApplicationError(
          "Role not found",

          httpStatus.NOT_FOUND,
        );
      }

      return role;
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;

      throw new Error(error?.message || "Failed to delete role.");
    }
  }

  async getRoles(
    filters: QueryFilter<IRole>,

    options: PaginationOptions,
  ): Promise<PaginatedResult<IRole>> {
    try {
      return await usePaginate<IRole>({
        model: Role,

        filters,

        options,
      });
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;

      throw new Error(error?.message || "An unexpected error occurred.");
    }
  }
}

export default new StaffService();
