import { ClientSession, QueryFilter, UpdateQuery } from "mongoose";
import httpStatus from "http-status";
import {
  usePaginate,
  PaginatedResult,
  PaginationOptions,
  ApplicationError,
} from "../../handlers";
import User, { IUser } from "./models/user.model";
export class UserService {
  async getAllUsers(
    filters: QueryFilter<IUser>,
    options: PaginationOptions,
  ): Promise<PaginatedResult<IUser>> {
    try {
      return await usePaginate<IUser>({
        model: User,
        filters,
        options,
      });
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;
      throw new Error(error?.message || "An unexpected error occurred.");
    }
  }
  async getUser(filter: QueryFilter<IUser>): Promise<IUser | null> {
    return User.findOne(filter).populate([
      {
        path: "avatar",
      },
    ]);
  }
  async updateUser(
    filter: QueryFilter<IUser>,
    update: UpdateQuery<IUser>,
    session?: ClientSession,
  ): Promise<IUser> {
    try {
      const updatedUser = await User.findOneAndUpdate(filter, update, {
        returnDocument: "after",
        session,
      }).populate([
        {
          path: "avatar",
        },
      ]);

      if (!updatedUser) {
        throw new ApplicationError(
          "User not found for update",
          httpStatus.NOT_FOUND,
        );
      }

      return updatedUser;
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;
      throw new Error(error?.message || "An unexpected error occurred.");
    }
  }
}

export default new UserService();
