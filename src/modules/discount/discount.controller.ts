import { Response } from "express";
import z from "zod";
import httpStatus from "http-status";

import { UserRequest } from "../../middlewares";
import { useAsyncHandler } from "../../handlers";
import {
  ApplicationError,
  paginationSchema,
  sendError,
  sendSuccess,
} from "../../handlers";

import discountService from "./discount.service";
import Discount, {
  DiscountStatus,
  DiscountType,
  IDiscount,
} from "./models/discount.model";
import { QueryFilter, Types } from "mongoose";
import { endOfDay, startOfDay } from "date-fns";
import ChallengeType from "../challenge/models/challenge-types.model";
import { ACCOUNT_SIZES } from "../challenge/constants";

export class DiscountController {
  createDiscount = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      const payload = z
        .object({
          name: z.string().min(1),
          code: z.string().min(1),
          type: z.nativeEnum(DiscountType),
          value: z.number().positive(),

          max_discount_amount: z.number().min(0).optional(),
          minimum_order_amount: z.number().min(0).optional(),

          challenge_types: z.array(z.string()).default([]),
          account_sizes: z.array(z.nativeEnum(ACCOUNT_SIZES)).default([]),

          usage_limit: z.number().int().positive().optional(),
          starts_at: z.coerce.date().optional(),
          expires_at: z.coerce.date().optional(),

          status: z.nativeEnum(DiscountStatus).default(DiscountStatus.ACTIVE),
        })
        .parse(req.body);

      const code = payload.code.toUpperCase();

      if (payload.challenge_types.length > 0) {
        const challengeTypeIds = payload.challenge_types.map(
          (id) => new Types.ObjectId(id),
        );

        const existing = await ChallengeType.find({
          _id: { $in: challengeTypeIds },
        }).select("_id");

        const existingSet = new Set(existing.map((c) => c._id.toString()));

        const invalid = challengeTypeIds.filter(
          (id) => !existingSet.has(id.toString()),
        );

        if (invalid.length > 0) {
          throw new ApplicationError(
            "One or more challenge types are invalid",
            httpStatus.BAD_REQUEST,
          );
        }
      }

      const existingDiscount = await discountService.getDiscount({ code });

      if (existingDiscount) {
        throw new ApplicationError(
          "Discount code already exists",
          httpStatus.CONFLICT,
        );
      }

      const discount = await discountService.createDiscount({
        ...payload,
        code,
        challenge_types: payload.challenge_types.map(
          (id) => new Types.ObjectId(id),
        ),
      });

      return sendSuccess({
        res,
        message: "Discount created successfully",
        data: discount,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  updateDiscount = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      const { discountId } = z
        .object({
          discountId: z
            .string()
            .regex(/^[0-9a-fA-F]{24}$/, "Invalid discount ID"),
        })
        .parse(req.params);

      const payload = z
        .object({
          name: z.string().min(1).optional(),
          code: z.string().min(1).optional(),
          type: z.nativeEnum(DiscountType).optional(),
          value: z.number().positive().optional(),
          max_discount_amount: z.number().positive().optional(),
          minimum_order_amount: z.number().min(0).optional(),
          challenge_types: z.array(z.string()).optional(),
          account_sizes: z.array(z.nativeEnum(ACCOUNT_SIZES)).optional(),
          usage_limit: z.number().int().positive().optional(),
          starts_at: z.coerce.date().optional(),
          expires_at: z.coerce.date().optional(),
          status: z.nativeEnum(DiscountStatus).optional(),
        })
        .parse(req.body);

      const updateData: any = { ...payload };

      if (payload.challenge_types?.length) {
        const ids = payload.challenge_types.map((id) => new Types.ObjectId(id));

        const existing = await ChallengeType.find({
          _id: { $in: ids },
        }).select("_id");

        const existingSet = new Set(existing.map((c) => c._id.toString()));

        const invalid = ids.filter((id) => !existingSet.has(id.toString()));

        if (invalid.length > 0) {
          throw new ApplicationError(
            "One or more challenge types are invalid",
            httpStatus.BAD_REQUEST,
          );
        }

        updateData.challenge_types = ids;
      }

      if (updateData.code) {
        updateData.code = updateData.code.toUpperCase();
      }

      const discount = await discountService.updateDiscount(
        { _id: discountId },
        updateData,
      );

      return sendSuccess({
        res,
        message: "Discount updated successfully",
        data: discount,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });

  getDiscount = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      const { discountId } = z
        .object({
          discountId: z
            .string()
            .regex(/^[0-9a-fA-F]{24}$/, "Invalid discount ID"),
        })
        .parse(req.params);

      const discount = await discountService.getDiscount({
        _id: discountId,
      });

      if (!discount) {
        throw new ApplicationError("Discount not found", httpStatus.NOT_FOUND);
      }

      return sendSuccess({
        res,
        message: "Discount fetched successfully",
        data: discount,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  getDiscounts = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      const query = paginationSchema
        .extend({
          search: z.string().optional(),
          status: z.nativeEnum(DiscountStatus).optional(),
          type: z.nativeEnum(DiscountType).optional(),
        })
        .parse(req.query);

      const filters: QueryFilter<IDiscount> = {};

      if (query.status) {
        filters.status = query.status;
      }

      if (query.type) {
        filters.type = query.type;
      }

      if (query.search) {
        filters.$or = [
          {
            name: {
              $regex: query.search,
              $options: "i",
            },
          },
          {
            code: {
              $regex: query.search,
              $options: "i",
            },
          },
        ];
      }
      if (query.start_date || query.end_date) {
        filters.created_at = {};

        if (query.start_date) {
          filters.created_at.$gte = startOfDay(query.start_date);
        }

        if (query.end_date) {
          filters.created_at.$lte = endOfDay(query.end_date);
        }
      }
      const discounts = await discountService.getDiscounts(filters, {
        page: query.page,
        per_page: query.per_page,
      });

      return sendSuccess({
        res,
        message: "Discounts fetched successfully",
        data: discounts,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  deleteDiscount = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      const { discountId } = z
        .object({
          discountId: z
            .string()
            .regex(/^[0-9a-fA-F]{24}$/, "Invalid discount ID"),
        })
        .parse(req.params);

      await discountService.deleteDiscount({
        _id: discountId,
      });

      return sendSuccess({
        res,
        message: "Discount deleted successfully",
        data: null,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  validateDiscount = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      try {
        const { code } = z
          .object({
            code: z.string().min(1),
          })
          .parse(req.params);

        const discount = await Discount.findOne({
          code: code.toUpperCase(),
          status: DiscountStatus.ACTIVE,
        });

        if (!discount) {
          throw new ApplicationError(
            "Invalid discount code",
            httpStatus.NOT_FOUND,
          );
        }

        const now = new Date();

        if (discount.starts_at && discount.starts_at > now) {
          throw new ApplicationError(
            "Discount is not active yet",
            httpStatus.BAD_REQUEST,
          );
        }

        if (discount.expires_at && discount.expires_at < now) {
          throw new ApplicationError(
            "Discount has expired",
            httpStatus.BAD_REQUEST,
          );
        }

        if (
          discount.usage_limit &&
          discount.redeemed_count >= discount.usage_limit
        ) {
          throw new ApplicationError(
            "Discount usage limit reached",
            httpStatus.BAD_REQUEST,
          );
        }

        return sendSuccess({
          res,
          message: "Discount is valid",
          data: discount,
        });
      } catch (error) {
        return sendError({
          res,
          error,
        });
      }
    },
  );
}
export default new DiscountController();
