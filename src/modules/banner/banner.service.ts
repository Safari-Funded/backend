import { ClientSession, QueryFilter, UpdateQuery } from "mongoose";
import {
  ApplicationError,
  PaginatedResult,
  PaginationOptions,
  usePaginate,
} from "../../handlers";
import httpStatus from "http-status";
import Banner from "./models/banner.model";
import { IBanner } from "./models";

export class BannerService {
  async createBanner(
    payload: Partial<IBanner>,

    session?: ClientSession,
  ): Promise<IBanner> {
    try {
      const displayOrder = payload.display_order ?? 0;

      await Banner.updateMany(
        {
          display_order: {
            $gte: displayOrder,
          },
        },

        {
          $inc: {
            display_order: 1,
          },
        },

        {
          session,
        },
      );

      const created = await Banner.create(
        [
          {
            ...payload,

            display_order: displayOrder,
          },
        ],

        {
          session,
        },
      );
      return created[0];
    } catch (error: any) {
      throw new Error(error?.message || "Failed to create banner");
    }
  }
  async updateBanner(
    filter: QueryFilter<IBanner>,
    update: UpdateQuery<IBanner>,
    session?: ClientSession,
  ): Promise<IBanner> {
    try {
      const updated = await Banner.findOneAndUpdate(filter, update, {
        returnDocument: "after",
        session,
      });

      if (!updated) {
        throw new ApplicationError("Banner not found", httpStatus.NOT_FOUND);
      }

      return updated;
    } catch (error: any) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new Error(error?.message || "Failed to update banner");
    }
  }

  async getAllBanners(
    filters: QueryFilter<IBanner>,
    options: PaginationOptions,
  ): Promise<PaginatedResult<IBanner>> {
    try {
      return await usePaginate<IBanner>({
        model: Banner,
        filters,
        options: {
          ...options,
          populate: [
            {
              path: "created_by",
              select: "first_name last_name email",
            },
          ],
          sort: {
            display_order: 1,
          },
        },
      });
    } catch (error: any) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new Error(error?.message || "Failed to fetch banners");
    }
  }

  async getBanner(filter: QueryFilter<IBanner>): Promise<IBanner | null> {
    return await Banner.findOne(filter).populate({
      path: "created_by",
      select: "first_name last_name email",
    });
  }

  async deleteBanner(
    filter: QueryFilter<IBanner>,
    session?: ClientSession,
  ): Promise<IBanner> {
    try {
      const deleted = await Banner.findOneAndDelete(filter, {
        session,
      });

      if (!deleted) {
        throw new ApplicationError("Banner not found", httpStatus.NOT_FOUND);
      }

      return deleted;
    } catch (error: any) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new Error(error?.message || "Failed to delete banner");
    }
  }

  async reorderBanners(
    banners: {
      id: string;
      display_order: number;
    }[],
    session?: ClientSession,
  ): Promise<void> {
    try {
      await Banner.bulkWrite(
        banners.map((banner) => ({
          updateOne: {
            filter: {
              _id: banner.id,
            },
            update: {
              $set: {
                display_order: banner.display_order,
              },
            },
          },
        })),
        {
          session,
        },
      );
    } catch (error: any) {
      throw new Error(error?.message || "Failed to reorder banners");
    }
  }
}

export default new BannerService();
