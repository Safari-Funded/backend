import { Response } from "express";
import z from "zod";
import httpStatus from "http-status";
import { startOfDay, endOfDay, format } from "date-fns";

import { UserRequest } from "../../middlewares";
import { exportQueue, useAsyncHandler } from "../../handlers";
import {
  ApplicationError,
  paginationSchema,
  sendError,
  sendSuccess,
  usePaginate,
} from "../../handlers";

import Affiliate, {
  AffiliateStatus,
  IAffiliate,
} from "./models/affiliate.model";
import affiliateService from "./affiliate.service";
import User, { IUser } from "../user/models/user.model";
import mongoose, { QueryFilter } from "mongoose";
import { formatCurrency, objectIdSchema, sanitizeString } from "../../helpers";
import { ManagerRequest } from "../manager/manager.guard";
import { AffiliatePayoutStatus, IAffiliatePayout } from "./models";
import AffiliatePayout from "./models/affiliate-payout.model";
import UserPayoutAccount from "../payout-account/models/payout-account.model";
import userService from "../user/user.service";
import kycService from "../kyc/kyc.service";
import authService from "../auth/auth.service";
import notificationService from "../notification/notification.service";
import { NotificationType } from "../notification/models";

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

        const metrics = await affiliateService.getAffiliateMetrics({
          affiliateId: affiliate._id.toString(),
        });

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

  // Manager
  getAffiliates = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const querySchema = paginationSchema.extend({
          status: z.nativeEnum(AffiliateStatus).optional(),
        });
        const { status, start_date, end_date, search, is_export, ...options } =
          querySchema.parse(req.query);

        const filters: QueryFilter<IAffiliate> = {};

        if (status) {
          filters.status = status;
        }

        if (start_date || end_date) {
          filters.created_at = {};

          if (start_date) {
            filters.created_at.$gte = startOfDay(new Date(start_date));
          }

          if (end_date) {
            filters.created_at.$lte = new Date(end_date);
          }
        }

        if (search) {
          const searchFilters: any[] = [];

          if (mongoose.isValidObjectId(search)) {
            searchFilters.push({
              _id: search,
            });

            searchFilters.push({
              challenge_account: search,
            });
          }

          const users = await User.find({
            $or: [
              {
                email: {
                  $regex: search,
                  $options: "i",
                },
              },
              {
                first_name: {
                  $regex: search,
                  $options: "i",
                },
              },
              {
                last_name: {
                  $regex: search,
                  $options: "i",
                },
              },
            ],
          }).select("_id");

          if (users.length > 0) {
            searchFilters.push({
              user: {
                $in: users.map((user) => user._id),
              },
            });
          }

          if (searchFilters.length > 0) {
            filters.$or = searchFilters;
          }
        }
        if (is_export) {
          await exportQueue.add("affiliates", {
            email: req.manager!.email,
            subject: "Affiliate Export",
            model: "Affiliate",
            fileName: "Affiliate",
            filter: filters,
            populate: [
              {
                path: "user",
              },
            ],
            columns: [
              {
                header: "ID",
                key: "_id",
              },
              {
                header: "First Name",
                key: "user.first_name",
              },
              {
                header: "Last Name",
                key: "user.last_name",
              },
              {
                header: "Email",
                key: "user.email",
              },
              {
                header: "Phone Number",
                key: "user.phone_number",
              },
              {
                header: "Code",
                key: "code",
              },
              {
                header: "Balance",
                key: "balance",
                formatter: (val) => formatCurrency(val),
              },
              {
                header: "Joined",
                key: "created_at",
                formatter: (val) => format(new Date(val), "dd MMM yyyy"),
              },
            ],
          });

          return sendSuccess({
            res,
            message: "Export started successfully",
            data: {},
          });
        }
        const result = await affiliateService.getAffiliates(filters, options);
        return sendSuccess({
          res,
          message: "Affiliates retrieved",
          data: result,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
  getManagerAffiliateMetrics = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const { start_date, end_date } = paginationSchema.parse(req.query);
        const { affiliateId } = z
          .object({
            affiliateId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          })
          .parse(req.params);
        if (!(await affiliateService.getAffiliate({ _id: affiliateId })))
          throw new ApplicationError(
            "Affiliate not found",
            httpStatus.NOT_FOUND,
          );
        const metrics = await affiliateService.getAffiliateMetrics({
          affiliateId: affiliateId,
          start_date: start_date ? startOfDay(new Date(start_date)) : undefined,
          end_date: end_date ? new Date(end_date) : undefined,
        });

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
  getManagerAffiliateOverview = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const { start_date, end_date } = paginationSchema.parse(req.query);

        const startDate = start_date
          ? startOfDay(new Date(start_date))
          : undefined;

        const endDate = end_date ? endOfDay(new Date(end_date)) : undefined;

        const [metrics, totalAffiliates, activeAffiliates] = await Promise.all([
          affiliateService.getAffiliateMetrics({
            start_date: startDate,
            end_date: endDate,
          }),
          Affiliate.countDocuments(),
          Affiliate.countDocuments({
            status: AffiliateStatus.ACTIVE,
          }),
        ]);

        return sendSuccess({
          res,
          message: "Affiliate overview fetched successfully",
          data: {
            ...metrics,
            total_affiliates: totalAffiliates,
            active_affiliates: activeAffiliates,
          },
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
  getAffiliateReferrals = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const { start_date, end_date, search, ...options } =
          paginationSchema.parse(req.query);
        const { affiliateId } = z
          .object({
            affiliateId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          })
          .parse(req.params);
        if (!(await affiliateService.getAffiliate({ _id: affiliateId })))
          throw new ApplicationError(
            "Affiliate not found",
            httpStatus.NOT_FOUND,
          );
        const filters: QueryFilter<IUser> = {
          referred_by: affiliateId,
        };
        if (start_date || end_date) {
          filters.created_at = {};

          if (start_date) {
            filters.created_at.$gte = startOfDay(
              startOfDay(new Date(start_date)),
            );
          }

          if (end_date) {
            filters.created_at.$lte = endOfDay(endOfDay(new Date(end_date)));
          }
        }

        if (search) {
          filters.$or = [
            {
              first_name: {
                $regex: search,
                $options: "i",
              },
            },
            {
              last_name: {
                $regex: search,
                $options: "i",
              },
            },
            {
              email: {
                $regex: search,
                $options: "i",
              },
            },
          ];
        }

        const users = await userService.getAllUsers(filters, options);

        return sendSuccess({
          res,
          message: "Users fetched successfully",
          data: users,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
  updateAffiliateStatus = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const { affiliateId } = z
          .object({
            affiliateId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          })
          .parse(req.params);
        const { status } = z
          .object({
            status: z.nativeEnum(AffiliateStatus).optional(),
          })
          .parse(req.body);
        const update = await affiliateService.updateAffiliate(
          { _id: affiliateId },
          {
            status,
          },
        );
        return sendSuccess({
          res,
          message: "Affiliate status updated",
          data: update,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
  getManagerAffiliatePayouts = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const query = paginationSchema
          .extend({
            status: z.nativeEnum(AffiliatePayoutStatus).optional(),
            affiliate_id: objectIdSchema.optional(),
          })
          .parse(req.query);

        const filters: QueryFilter<IAffiliatePayout> = {};
        if (query.affiliate_id) {
          filters.affiliate = query.affiliate_id;
        }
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
        if (query.search) {
          const searchFilters: any[] = [];

          if (mongoose.isValidObjectId(query.search)) {
            searchFilters.push({
              _id: query.search,
            });

            searchFilters.push({
              affiliate: query.search,
            });
          }

          const users = await User.find({
            $or: [
              {
                email: {
                  $regex: query.search,
                  $options: "i",
                },
              },
              {
                first_name: {
                  $regex: query.search,
                  $options: "i",
                },
              },
              {
                last_name: {
                  $regex: query.search,
                  $options: "i",
                },
              },
            ],
          }).select("_id");

          if (users.length > 0) {
            searchFilters.push({
              user: {
                $in: users.map((user) => user._id),
              },
            });
          }

          if (searchFilters.length > 0) {
            filters.$or = searchFilters;
          }
        }
        if (query.is_export) {
          await exportQueue.add("affiliate-payout", {
            email: req.manager!.email,
            subject: "AffiliatePayout Export",
            model: "AffiliatePayout",
            fileName: "AffiliatePayout",
            filter: filters,
            populate: [
              {
                path: "user",
              },
            ],
            columns: [
              {
                header: "ID",
                key: "_id",
              },
              {
                header: "First Name",
                key: "user.first_name",
              },
              {
                header: "Last Name",
                key: "user.last_name",
              },
              {
                header: "Email",
                key: "user.email",
              },
              {
                header: "Phone Number",
                key: "user.phone_number",
              },
              {
                header: "Amount",
                key: "amount",
                formatter: (val) => formatCurrency(val),
              },
              {
                header: "Status",
                key: "status",
                formatter: (val) => formatCurrency(val),
              },
              {
                header: "Joined",
                key: "created_at",
                formatter: (val) => format(new Date(val), "dd MMM yyyy"),
              },
            ],
          });

          return sendSuccess({
            res,
            message: "Export started successfully",
            data: {},
          });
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
  getAffiliatePayout = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const { payout_id } = z
          .object({
            payout_id: objectIdSchema,
          })
          .parse(req.params);
        const payout = await affiliateService.getAffiliatePayout({
          _id: payout_id,
        });
        if (!payout) {
          throw new ApplicationError("Payout not found", httpStatus.NOT_FOUND);
        }
        return sendSuccess({ res, message: "Payout Retrieved", data: payout });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
  updateAffiliatePayout = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const { payout_id } = z
          .object({
            payout_id: objectIdSchema,
          })
          .parse(req.params);

        const schema = z.object({
          status: z.nativeEnum(AffiliatePayoutStatus),
          failure_reason: z.string().optional(),
        });

        const { status, failure_reason } = schema.parse(req.body);

        const payout = await AffiliatePayout.findById(payout_id);

        if (!payout) {
          throw new ApplicationError(
            "Affiliate payout not found",
            httpStatus.NOT_FOUND,
          );
        }

        const update: Partial<IAffiliatePayout> = {
          status,
        };

        if (status === AffiliatePayoutStatus.APPROVED) {
          update.approved_at = new Date();
        }

        if (status === AffiliatePayoutStatus.COMPLETED) {
          update.processed_at = new Date();
        }

        if (status === AffiliatePayoutStatus.REJECTED) {
          if (!failure_reason) {
            throw new ApplicationError(
              "Failure reason is required when rejecting payout",
              httpStatus.BAD_REQUEST,
            );
          }

          update.failure_reason = failure_reason;
        }

        if (status === AffiliatePayoutStatus.FAILED) {
          update.failure_reason = failure_reason || "Payout failed";
        }

        const updatedPayout = await AffiliatePayout.findByIdAndUpdate(
          payout_id,
          update,
          {
            returnDocument: "after",
          },
        )
          .populate("user")
          .populate("affiliate");

        if (!updatedPayout) {
          throw new ApplicationError(
            "Failed to update affiliate payout",
            httpStatus.INTERNAL_SERVER_ERROR,
          );
        }

        notificationService.recordNotification({
          user: updatedPayout.user._id.toString(),
          type: NotificationType.AFFILIATE_PAYOUT,
          title: "Your affiliate payout status has changed",
          message: `Your affiliate payout status has been updated to ${status}`,
          meta: {
            payout_id: updatedPayout._id.toString(),
            affiliate_id: updatedPayout.affiliate._id.toString(),
            status,
            amount: updatedPayout.amount,
            currency: updatedPayout.currency,
            failure_reason: updatedPayout.failure_reason || null,
          },
          broadcast: true,
        });

        return sendSuccess({
          res,
          message: "Affiliate payout updated successfully",
          data: updatedPayout,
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

export default new AffiliateController();
