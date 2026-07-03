import { ClientSession, QueryFilter, UpdateQuery } from "mongoose";
import httpStatus from "http-status";

import {
  ApplicationError,
  PaginatedResult,
  PaginationOptions,
  usePaginate,
} from "../../handlers";

import Discount, { IDiscount } from "./models/discount.model";

export class DiscountService {
  async createDiscount(
    payload: Partial<IDiscount>,
    session?: ClientSession,
  ): Promise<IDiscount> {
    try {
      const [discount] = await Discount.create([payload], { session });
      return discount;
    } catch (error: any) {
      throw new Error(error?.message || "Failed to create discount.");
    }
  }

  async getDiscount(filter: QueryFilter<IDiscount>): Promise<IDiscount | null> {
    return Discount.findOne(filter);
  }

  async getDiscounts(
    filters: QueryFilter<IDiscount>,
    options: PaginationOptions,
  ): Promise<PaginatedResult<IDiscount>> {
    try {
      return await usePaginate<IDiscount>({
        model: Discount,
        filters,
        options,
      });
    } catch (error: any) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new Error(error?.message || "An unexpected error occurred.");
    }
  }

  async updateDiscount(
    filter: QueryFilter<IDiscount>,
    update: UpdateQuery<IDiscount>,
    session?: ClientSession,
  ): Promise<IDiscount> {
    try {
      const discount = await Discount.findOneAndUpdate(filter, update, {
        returnDocument: "after",
        session,
      });

      if (!discount) {
        throw new ApplicationError("Discount not found", httpStatus.NOT_FOUND);
      }

      return discount;
    } catch (error: any) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new Error(error?.message || "Failed to update discount.");
    }
  }

  async deleteDiscount(
    filter: QueryFilter<IDiscount>,
    session?: ClientSession,
  ): Promise<void> {
    try {
      const discount = await Discount.findOneAndDelete(filter, {
        session,
      });

      if (!discount) {
        throw new ApplicationError("Discount not found", httpStatus.NOT_FOUND);
      }
    } catch (error: any) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new Error(error?.message || "Failed to delete discount.");
    }
  }

  async incrementRedeemedCount(
    params: {
      discount_id?: string;
      code?: string;
    },
    session?: ClientSession,
  ): Promise<IDiscount | null> {
    try {
      const filter: QueryFilter<IDiscount> = {};

      if (params.discount_id) {
        filter._id = params.discount_id;
      } else if (params.code) {
        filter.code = params.code.toUpperCase();
      } else {
        return null;
      }

      return await Discount.findOneAndUpdate(
        filter,
        {
          $inc: {
            redeemed_count: 1,
          },
        },
        {
          returnDocument: "after",
          session,
        },
      );
    } catch {
      return null;
    }
  }
}

export default new DiscountService();
