import { ClientSession, QueryFilter, UpdateQuery } from "mongoose";
import UserPayoutAccount, {
  IUserPayoutAccount,
  PayoutAccountType,
} from "./models/payout-account.model";
import {
  ApplicationError,
  PaginatedResult,
  PaginationOptions,
  usePaginate,
} from "../../handlers";
import httpStatus from "http-status";

export class PayoutAccountService {
  async createPayoutAccount(
    payload: Partial<IUserPayoutAccount>,
    session?: ClientSession,
  ): Promise<IUserPayoutAccount> {
    try {
      const [account] = await UserPayoutAccount.create([payload], {
        session,
      });

      return account;
    } catch (error: any) {
      throw new Error(error?.message || "Failed to create payout account.");
    }
  }

  async getPayoutAccount(
    filter: QueryFilter<IUserPayoutAccount>,
  ): Promise<IUserPayoutAccount | null> {
    return UserPayoutAccount.findOne(filter).populate("user");
  }

  async getPayoutAccounts(
    filters: QueryFilter<IUserPayoutAccount>,
    options: PaginationOptions,
  ): Promise<PaginatedResult<IUserPayoutAccount>> {
    try {
      return await usePaginate<IUserPayoutAccount>({
        model: UserPayoutAccount,
        filters,
        options: {
          ...options,
          populate: [
            {
              path: "user",
            },
          ],
        },
      });
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;
      throw new Error(error?.message || "Failed to fetch payout accounts.");
    }
  }

  async getUserPayoutAccounts(userId: string): Promise<IUserPayoutAccount[]> {
    return UserPayoutAccount.find({ user: userId })
      .sort({ created_at: -1 })
      .populate("user");
  }

  async updatePayoutAccount(
    filter: QueryFilter<IUserPayoutAccount>,
    update: UpdateQuery<IUserPayoutAccount>,
    session?: ClientSession,
  ): Promise<IUserPayoutAccount> {
    try {
      const account = await UserPayoutAccount.findOneAndUpdate(filter, update, {
        returnDocument: "after",
        session,
      });

      if (!account) {
        throw new ApplicationError(
          "Payout account not found",
          httpStatus.NOT_FOUND,
        );
      }

      return account;
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;
      throw new Error(error?.message || "Failed to update payout account.");
    }
  }
  async updateMultiplePayoutAccount(
    filter: QueryFilter<IUserPayoutAccount>,
    update: UpdateQuery<IUserPayoutAccount>,
    session?: ClientSession,
  ): Promise<number> {
    try {
      const result = await UserPayoutAccount.updateMany(filter, update, {
        session,
      });

      return result.modifiedCount;
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;
      throw new Error(error?.message || "Failed to update payout accounts.");
    }
  }

  async deletePayoutAccount(
    filter: QueryFilter<IUserPayoutAccount>,
    session?: ClientSession,
  ): Promise<void> {
    try {
      const deleted = await UserPayoutAccount.findOneAndDelete(filter, {
        session,
      });

      if (!deleted) {
        throw new ApplicationError(
          "Payout account not found",
          httpStatus.NOT_FOUND,
        );
      }
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;
      throw new Error(error?.message || "Failed to delete payout account.");
    }
  }
  async setDefaultPayoutAccount(
    userId: string,
    accountId: string,
    session?: ClientSession,
  ): Promise<IUserPayoutAccount> {
    try {
      await UserPayoutAccount.updateMany(
        { user: userId },
        { is_default: false },
        { session },
      );
      const account = await UserPayoutAccount.findOneAndUpdate(
        { _id: accountId, user: userId },
        { is_default: true },
        { returnDocument: "after", session },
      );

      if (!account) {
        throw new ApplicationError(
          "Payout account not found",
          httpStatus.NOT_FOUND,
        );
      }

      return account;
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;
      throw new Error(
        error?.message || "Failed to set default payout account.",
      );
    }
  }

  async getDefaultPayoutAccount(
    userId: string,
  ): Promise<IUserPayoutAccount | null> {
    return UserPayoutAccount.findOne({
      user: userId,
      is_default: true,
    }).populate("user");
  }

  async upsertPayoutAccount(
    filter: QueryFilter<IUserPayoutAccount>,
    update: UpdateQuery<IUserPayoutAccount>,
    session?: ClientSession,
  ): Promise<IUserPayoutAccount> {
    try {
      const account = await UserPayoutAccount.findOneAndUpdate(filter, update, {
        returnDocument: "after",
        upsert: true,
        session,
      });

      return account;
    } catch (error: any) {
      throw new Error(error?.message || "Failed to upsert payout account.");
    }
  }
}

export default new PayoutAccountService();
