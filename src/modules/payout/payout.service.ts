import { ClientSession, QueryFilter, UpdateQuery } from "mongoose";
import { IPayout } from "./models";
import Payout from "./models/payout.model";
import {
  ApplicationError,
  PaginatedResult,
  PaginationOptions,
  usePaginate,
} from "../../handlers";
import httpStatus from "http-status";

export class PayoutService {
  async createPayout(
    payload: Partial<IPayout>,
    session?: ClientSession,
  ): Promise<IPayout> {
    try {
      const [payout] = await Payout.create([payload], {
        session,
      });

      return payout;
    } catch (error: any) {
      throw new Error(error?.message || "Failed to create payout.");
    }
  }
  async getPayout(filter: QueryFilter<IPayout>): Promise<IPayout | null> {
    return Payout.findOne(filter);
  }
  async updatePayout(
    filter: QueryFilter<IPayout>,
    update: UpdateQuery<IPayout>,
    session?: ClientSession,
  ): Promise<IPayout> {
    try {
      const payout = await Payout.findOneAndUpdate(filter, update, {
        returnDocument: "after",
        session,
      });

      if (!payout) {
        throw new ApplicationError("Payout not found", httpStatus.NOT_FOUND);
      }

      return payout;
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;

      throw new Error(error?.message || "Failed to update payout.");
    }
  }
  async getPayouts(
    filters: QueryFilter<IPayout>,
    options: PaginationOptions,
  ): Promise<PaginatedResult<IPayout>> {
    try {
      return await usePaginate<IPayout>({
        model: Payout,
        filters,
        options: {
          ...options,
          populate: [
            {
              path: "user",
            },
            {
              path: "challenge_account",
              populate: {
                path: "challenge_type",
                select: "-phases -price_config",
              },
            },
            {
              path: "payout_account",
            },
          ],
        },
      });
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;
      throw new Error(error?.message || "An unexpected error occurred.");
    }
  }
}
export default new PayoutService();
