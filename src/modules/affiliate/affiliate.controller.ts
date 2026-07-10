import { Response } from "express";
import z from "zod";
import httpStatus from "http-status";
import { startOfDay, endOfDay } from "date-fns";

import { UserRequest } from "../../middlewares";
import { useAsyncHandler } from "../../handlers";
import {
  ApplicationError,
  paginationSchema,
  sendError,
  sendSuccess,
  usePaginate,
} from "../../handlers";

import Affiliate, { AffiliateStatus } from "./models/affiliate.model";
import affiliateService from "./affiliate.service";
import User, { IUser } from "../user/models/user.model";
import mongoose, { QueryFilter } from "mongoose";
import { sanitizeString } from "../../helpers";
import { ManagerRequest } from "../manager/manager.guard";
import { AffiliatePayoutStatus, IAffiliatePayout } from "./models";
import AffiliatePayout from "./models/affiliate-payout.model";
import UserPayoutAccount from "../payout-account/models/payout-account.model";
import userService from "../user/user.service";
import kycService from "../kyc/kyc.service";
import authService from "../auth/auth.service";

export class AffiliateController {
  joinAffiliate = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      const payload = z
        .object({
          code: z.string().min(4).max(12),
        })
        .parse(req.body);

      const userId = req.user!._id;
      const existing = await affiliateService.getAffiliate({
        user: userId,
      });

      if (existing) {
        throw new ApplicationError(
          "You are already an affiliate",
          httpStatus.CONFLICT,
        );
      }

      const affiliate = await affiliateService.createAffiliate({
        user: userId,
        code: sanitizeString(payload.code),
      });

      return sendSuccess({
        res,
        message: "Joined affiliate successfully",
        data: {
          ...affiliate.toObject(),
          referral_link: affiliateService.buildAffiliateUrl(affiliate.code),
        },
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });

  changeAffiliateCode = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      try {
        const { affiliateId } = z
          .object({
            affiliateId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          })
          .parse(req.params);

        const { code } = z
          .object({
            code: z.string().min(4).max(12),
          })
          .parse(req.body);

        const affiliate = await affiliateService.changeAffiliateCode({
          affiliateId,
          userId: req.user!._id.toString(),
          newCode: sanitizeString(code),
        });

        return sendSuccess({
          res,
          message: "Affiliate code updated successfully",
          data: {
            ...affiliate.toObject(),
            referral_link: affiliateService.buildAffiliateUrl(affiliate.code),
          },
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
  isAffiliate = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      const affiliate = await affiliateService.getAffiliate({
        user: req.user!._id,
      });

      return sendSuccess({
        res,
        message: "Affiliate status fetched successfully",
        data: {
          affiliate: {
            ...(affiliate && {
              ...affiliate.toObject(),
              referral_link: affiliateService.buildAffiliateUrl(affiliate.code),
            }),
          },
          is_affiliate: !!affiliate,
        },
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });

  getAffiliate = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      const { affiliateId } = z
        .object({
          affiliateId: z.string().regex(/^[0-9a-fA-F]{24}$/),
        })
        .parse(req.params);
      const affiliate = await affiliateService.getAffiliate({
        _id: affiliateId,
      });

      if (!affiliate) {
        throw new ApplicationError("Affiliate not found", httpStatus.NOT_FOUND);
      }

      return sendSuccess({
        res,
        message: "Affiliate fetched successfully",
        data: {
          ...affiliate.toObject(),
          referral_link: affiliateService.buildAffiliateUrl(affiliate.code),
        },
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });
  getAffiliateByCode = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      try {
        const { code } = z
          .object({
            code: z.string().min(1),
          })
          .parse(req.params);

        const affiliate = await Affiliate.findOne({
          code: code.toUpperCase(),
        }).populate<{ user: IUser }>("user", "firstName");

        if (!affiliate) {
          return sendSuccess({
            res,
            message: "Affiliate checked successfully",
            data: {
              isAffiliate: false,
              name: null,
            },
          });
        }

        return sendSuccess({
          res,
          message: "Affiliate checked successfully",
          data: {
            isAffiliate: true,
            name: affiliate.user.first_name ?? null,
          },
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
  getAffiliateMetrics = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      try {
        const affiliate = await affiliateService.getAffiliate({
          user: req.user!._id,
        });

        if (!affiliate) {
          throw new ApplicationError(
            "Affiliate not found",
            httpStatus.NOT_FOUND,
          );
        }

        const metrics = await affiliateService.getAffiliateMetrics(
          affiliate._id.toString(),
        );

        return sendSuccess({
          res,
          message: "Affiliate metrics fetched successfully",
          data: metrics,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
  requestAffiliatePayout = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      const session = await mongoose.startSession();

      try {
        session.startTransaction();

        const payload = z
          .object({
            password: z
              .string()
              .min(8, "Password must be at least 8 characters long"),
            payout_account: z.string().regex(/^[0-9a-fA-F]{24}$/),
            amount: z.number().min(50, "Minimum affiliate payout is $50"),
          })
          .parse(req.body);

        const userId = req.user!._id.toString();

        await authService.isPasswordValid({
          userId,
          password: payload.password,
        });

        const affiliate = await Affiliate.findOne({
          user: userId,
          status: AffiliateStatus.ACTIVE,
        }).session(session);

        if (!affiliate) {
          throw new ApplicationError(
            "Affiliate account not found",
            httpStatus.NOT_FOUND,
          );
        }

        if (affiliate.balance <= 0) {
          throw new ApplicationError(
            "No affiliate balance available",
            httpStatus.BAD_REQUEST,
          );
        }

        if (payload.amount > affiliate.balance) {
          throw new ApplicationError(
            "Requested amount exceeds available balance",
            httpStatus.BAD_REQUEST,
          );
        }

        const existingPending = await AffiliatePayout.findOne({
          user: userId,
          affiliate: affiliate._id,
          status: {
            $in: [
              AffiliatePayoutStatus.PENDING,
              AffiliatePayoutStatus.APPROVED,
              AffiliatePayoutStatus.PROCESSING,
            ],
          },
        }).session(session);

        if (existingPending) {
          throw new ApplicationError(
            "You already have a pending affiliate payout",
            httpStatus.CONFLICT,
          );
        }

        const payoutAccount = await UserPayoutAccount.findOne({
          _id: payload.payout_account,
          user: userId,
        }).session(session);

        if (!payoutAccount) {
          throw new ApplicationError(
            "Payout account not found",
            httpStatus.NOT_FOUND,
          );
        }

        const isKycCompleted = await kycService.isKycCompleted(userId);

        if (!isKycCompleted) {
          throw new ApplicationError(
            "Please complete KYC before requesting payout",
            httpStatus.BAD_REQUEST,
          );
        }

        affiliate.balance -= payload.amount;
        await affiliate.save({ session });

        const [payout] = await AffiliatePayout.create(
          [
            {
              user: userId,
              affiliate: affiliate._id,
              amount: payload.amount,
              currency: "USD",
              payout_account: payoutAccount._id,
              status: AffiliatePayoutStatus.PENDING,

              payout_account_snapshot: {
                type: payoutAccount.type,
                bank:
                  payoutAccount.type === "bank"
                    ? {
                        bank_name: payoutAccount.bank?.bank_name,
                        account_number: payoutAccount.bank?.account_number,
                        account_name: payoutAccount.bank?.account_name,
                        currency: payoutAccount.bank?.currency,
                      }
                    : undefined,
                crypto:
                  payoutAccount.type === "crypto"
                    ? {
                        currency: payoutAccount.crypto?.currency,
                        network: payoutAccount.crypto?.network,
                        wallet_address: payoutAccount.crypto?.wallet_address,
                      }
                    : undefined,
              },
            },
          ],
          { session },
        );

        await session.commitTransaction();

        return sendSuccess({
          res,
          message: "Affiliate payout request created successfully",
          data: payout,
        });
      } catch (error) {
        await session.abortTransaction();
        return sendError({ res, error });
      } finally {
        await session.endSession();
      }
    },
  );
  getAllAffiliatePayouts = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      try {
        const query = paginationSchema
          .extend({
            status: z.nativeEnum(AffiliatePayoutStatus).optional(),
          })
          .parse(req.query);

        const userId = req.user!._id;

        const filters: QueryFilter<IAffiliatePayout> = {
          user: userId,
        };
        if (query.status) {
          filters.status = query.status;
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

        const result = await affiliateService.getAffiliatePayouts(
          filters,
          query,
        );

        return sendSuccess({
          res,
          message: "Affiliate payouts fetched successfully",
          data: result,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
}

export default new AffiliateController();
