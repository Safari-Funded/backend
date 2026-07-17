import httpStatus from "http-status";
import {
  ApplicationError,
  exportQueue,
  paginationSchema,
  sendError,
  sendSuccess,
  useAsyncHandler,
} from "../../handlers";
import userService from "./user.service";
import { Response } from "express";
import { UserRequest } from "../../middlewares/auth/guard.middleware";
import metaService from "../meta/meta.service";
import z from "zod";
import mediaService from "../media/media.service";
import authService from "../auth/auth.service";
import {
  comparePassword,
  formatCurrency,
  formatDate,
  hashPassword,
  objectIdSchema,
} from "../../helpers";
import payoutAccountService from "../payout-account/payout-account.service";
import { IUserKyc, KycStatus } from "../kyc/models";
import kycService from "../kyc/kyc.service";
import ChallengeAccount, {
  ChallengeAccountStatus,
} from "../challenge/models/challenge-account.model";
import { ChallengePhases } from "../challenge/types";
import { ManagerRequest } from "../manager/manager.guard";
import { UserStatus } from "./models";
import {
  differenceInMilliseconds,
  endOfDay,
  endOfMonth,
  format,
  startOfDay,
  startOfMonth,
  subMilliseconds,
} from "date-fns";
import Payout, { PayoutStatus } from "../payout/models/payout.model";
import UserKyc from "../kyc/models/kyc.model";
import User from "./models/user.model";

export class UserController {
  getProfile = useAsyncHandler(async (req: UserRequest, res: Response) => {
    const user = await userService.getUser({
      _id: req.user?._id,
    });

    if (!user) {
      throw new ApplicationError("User not found", httpStatus.NOT_FOUND);
    }

    const country = user.country
      ? await metaService.getSingleCountry(String(user.country))
      : user.country;

    return sendSuccess({
      res,
      message: "Profile fetched!",
      data: {
        ...user.toObject(),
        country,
      },
    });
  });
  updateProfile = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      const userId = req.user!._id;

      const body = z
        .object({
          first_name: z.string().trim().min(1).optional(),
          last_name: z.string().trim().min(1).optional(),
          country: z.string().trim().min(2).optional(),
          gender: z
            .enum(["male", "female", "other", "prefer_not_to_say"])
            .optional(),
          date_of_birth: z.coerce.date().optional(),
          trading_experience: z.string().trim().max(100).optional(),
        })
        .parse(req.body);

      const updatePayload: Record<string, any> = {};

      if (body.first_name) updatePayload.first_name = body.first_name;
      if (body.last_name) updatePayload.last_name = body.last_name;

      if (body.country) {
        const countryCode = body.country.toUpperCase();

        const validCountry = await metaService.getSingleCountry(countryCode);

        if (!validCountry) {
          throw new ApplicationError("Country not found", httpStatus.NOT_FOUND);
        }

        updatePayload.country = countryCode;
      }

      if (body.gender) {
        updatePayload.gender = body.gender;
      }

      if (body.date_of_birth) {
        updatePayload.date_of_birth = body.date_of_birth;
      }

      if (body.trading_experience) {
        updatePayload.trading_experience = body.trading_experience;
      }

      const user = await userService.updateUser({ _id: userId }, updatePayload);

      return sendSuccess({
        res,
        message: "Profile updated successfully",
        data: user,
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });
  changeAvatar = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      const userId = req.user!._id;
      const body = z
        .object({
          media_id: z.string().min(1, "Media ID is required"),
        })
        .parse(req.body);
      const mediaExists = await mediaService.getMedia({
        user: userId,
        _id: body.media_id,
      });
      if (!mediaExists)
        throw new ApplicationError(
          "Media not found for update",
          httpStatus.NOT_FOUND,
        );
      const user = await userService.updateUser(
        {
          _id: userId,
        },
        {
          avatar: mediaExists._id,
        },
      );
      return sendSuccess({
        res,
        message: "Profile Image Updated",
        data: user,
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });
  changePassword = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      const schema = z
        .object({
          current_password: z.string().min(8, "Current password is required"),
          new_password: z
            .string()
            .min(8, "Password must be at least 8 characters long")
            .regex(
              /[A-Z]/,
              "Password must contain at least one uppercase letter",
            )
            .regex(
              /[a-z]/,
              "Password must contain at least one lowercase letter",
            )
            .regex(/[0-9]/, "Password must contain at least one number")
            .regex(
              /[\W_]/,
              "Password must contain at least one special character",
            ),

          confirm_password: z.string(),
        })
        .refine((data) => data.new_password === data.confirm_password, {
          message: "Passwords must match",
          path: ["confirm_password"],
        });

      const { current_password, new_password } = schema.parse(req.body);

      const userAuth = await authService.getUserAuth({
        user: req.user!._id,
      });

      if (!userAuth) {
        throw new ApplicationError(
          "User authentication record not found",
          httpStatus.NOT_FOUND,
        );
      }

      const isPasswordValid = await comparePassword({
        password: current_password,
        hashedPassword: userAuth.password,
      });

      if (!isPasswordValid) {
        throw new ApplicationError(
          "Current password is incorrect",
          httpStatus.BAD_REQUEST,
        );
      }

      const isSamePassword = await comparePassword({
        password: new_password,
        hashedPassword: userAuth.password,
      });

      if (isSamePassword) {
        throw new ApplicationError(
          "New password must be different from your current password",
          httpStatus.BAD_REQUEST,
        );
      }

      const hashedPassword = await hashPassword(new_password);

      await authService.updateUserAuth(
        {
          _id: userAuth._id,
        },
        {
          password: hashedPassword,
        },
      );

      await authService.revokeTokens(req.user!._id.toString());

      return sendSuccess({
        res,
        message: "Password changed successfully. Please login again.",
        data: null,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  getLifetimeStats = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      try {
        const userId = req.user!._id;

        const stats = await ChallengeAccount.aggregate([
          { $match: { user: userId } },
          {
            $group: {
              _id: null,
              total_challenges: { $sum: 1 },

              active_accounts: {
                $sum: {
                  $cond: [
                    { $eq: ["$status", ChallengeAccountStatus.ACTIVE] },
                    1,
                    0,
                  ],
                },
              },

              phases_passed: {
                $sum: {
                  $cond: [{ $ne: ["$phase", ChallengePhases.PHASE_1] }, 1, 0],
                },
              },
            },
          },
        ]);

        const result = stats[0] || {
          total_challenges: 0,
          active_accounts: 0,
          phases_passed: 0,
        };

        return sendSuccess({
          res,
          message: "Stats Fetched",
          data: {
            total_challenges: result.total_challenges,
            phases_passed: result.phases_passed,
            total_payout: formatCurrency(0),
            competitions_won: 0,
            active_accounts: result.active_accounts,
            member_since: formatDate(req.user!.created_at),
          },
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
  getPendingTask = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      const user = await userService.getUser({
        _id: req.user!._id,
      });

      if (!user) {
        throw new ApplicationError("User not found", httpStatus.NOT_FOUND);
      }

      const email_verified = Boolean(user.is_email_verified);
      const kycs = await kycService.getUserKycs(user._id.toString());

      const kycMap: Record<string, boolean> = {
        government_id: false,
        proof_of_address: false,
        liveness_check: false,
      };

      kycs.forEach((kyc: IUserKyc) => {
        if (kyc.status === KycStatus.APPROVED) {
          kycMap[kyc.type] = true;
        }
      });

      const kyc_completed =
        kycMap.government_id &&
        kycMap.proof_of_address &&
        kycMap.liveness_check;

      const payoutAccounts = await payoutAccountService.getUserPayoutAccounts(
        user._id.toString(),
      );

      const payout_account_set = payoutAccounts.length > 0;

      return sendSuccess({
        res,
        message: "Pending tasks fetched",
        data: {
          email: {
            value: user.email,
            completed: Boolean(user.is_email_verified),
          },

          kyc: {
            completed: kyc_completed,
            breakdown: kycMap,
          },

          payout_account: {
            completed: payoutAccounts.length > 0,
            count: payoutAccounts.length,
          },
        },
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });

  getAllUsers = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    try {
      const querySchema = paginationSchema.extend({
        status: z.nativeEnum(UserStatus).optional(),
      });

      const { search, status, start_date, end_date, is_export, ...otherQuery } =
        querySchema.parse(req.query);

      const filters: Record<string, any> = {};

      if (status) {
        filters.status = status;
      }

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
      if (is_export) {
        await exportQueue.add("users", {
          email: req.manager!.email,
          subject: "Users Export",
          model: "User",
          fileName: "User",
          filter: filters,
          columns: [
            {
              header: "First Name",
              key: "first_name",
            },
            {
              header: "Last Name",
              key: "last_name",
            },
            {
              header: "Email",
              key: "email",
            },
            {
              header: "Phone",
              key: "phone_number",
            },
            {
              header: "Joined",
              key: "created_at",
              formatter: (date) => format(new Date(date), "dd MMM yyyy"),
            },
          ],
        });

        return sendSuccess({
          res,
          message: "Export started successfully",
          data: {},
        });
      }

      const users = await userService.getAllUsers(filters, otherQuery);

      return sendSuccess({
        res,
        message: "Users fetched successfully",
        data: users,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  getUser = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    try {
      const { user_id } = z
        .object({
          user_id: objectIdSchema,
        })
        .parse(req.params);

      const user = await userService.getUser({
        _id: user_id,
      });

      if (!user) {
        throw new ApplicationError("User not found", httpStatus.NOT_FOUND);
      }

      const [accountStats, payoutStats, isKycComplete] = await Promise.all([
        ChallengeAccount.aggregate([
          {
            $match: {
              user: user._id,
            },
          },
          {
            $group: {
              _id: null,
              totalAccounts: {
                $sum: 1,
              },
              totalPnL: {
                $sum: {
                  $subtract: ["$balance", "$starting_balance"],
                },
              },
              winningAccounts: {
                $sum: {
                  $cond: [
                    {
                      $gt: ["$balance", "$starting_balance"],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ]),

        Payout.aggregate([
          {
            $match: {
              user: user._id,
              status: PayoutStatus.COMPLETED,
            },
          },
          {
            $group: {
              _id: null,
              totalPayouts: {
                $sum: 1,
              },
              totalWithdrawn: {
                $sum: "$payout_amount",
              },
            },
          },
        ]),

        kycService.isKycCompleted(String(user._id)),
      ]);

      const accountData = accountStats[0] || {
        totalAccounts: 0,
        totalPnL: 0,
        winningAccounts: 0,
      };

      const payoutData = payoutStats[0] || {
        totalPayouts: 0,
        totalWithdrawn: 0,
      };

      const winRate =
        accountData.totalAccounts > 0
          ? Number(
              (
                (accountData.winningAccounts / accountData.totalAccounts) *
                100
              ).toFixed(2),
            )
          : 0;

      return sendSuccess({
        res,
        message: "User fetched successfully",
        data: {
          user,
          statistics: {
            total_accounts: accountData.totalAccounts,
            total_pnl: accountData.totalPnL,
            win_rate: winRate,
            total_payouts: payoutData.totalPayouts,
            total_withdrawn: payoutData.totalWithdrawn,
            is_kyc_complete: isKycComplete,
          },
        },
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  toggleUser = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    try {
      const { user_id } = z
        .object({
          user_id: objectIdSchema,
        })
        .parse(req.params);

      const user = await userService.getUser({
        _id: user_id,
      });

      if (!user) {
        throw new ApplicationError("User not found", httpStatus.NOT_FOUND);
      }

      const updatedUser = await userService.updateUser(
        {
          _id: user._id,
        },
        {
          is_disabled: !user.is_disabled,
        },
      );

      return sendSuccess({
        res,
        message: updatedUser.is_disabled
          ? "User disabled successfully"
          : "User enabled successfully",
        data: updatedUser,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  getUserSummary = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const { start_date, end_date } = paginationSchema.parse(req.query);

        const now = new Date();

        const startDate = start_date
          ? startOfDay(new Date(start_date))
          : startOfMonth(now);

        const endDate = end_date
          ? endOfDay(new Date(end_date))
          : endOfMonth(now);

        const periodLength = differenceInMilliseconds(endDate, startDate);

        const previousStartDate = subMilliseconds(startDate, periodLength);

        const previousEndDate = subMilliseconds(endDate, periodLength);

        const [
          currentTotalTraders,
          previousTotalTraders,

          currentSuspended,
          previousSuspended,

          currentActive,
          previousActive,

          currentPendingKyc,
          previousPendingKyc,
        ] = await Promise.all([
          // Total Traders
          User.aggregate([
            {
              $match: {
                created_at: {
                  $gte: startDate,
                  $lte: endDate,
                },
              },
            },
            {
              $count: "count",
            },
          ]),

          User.aggregate([
            {
              $match: {
                created_at: {
                  $gte: previousStartDate,
                  $lte: previousEndDate,
                },
              },
            },
            {
              $count: "count",
            },
          ]),

          // Suspended Users
          User.aggregate([
            {
              $match: {
                is_disabled: true,
                created_at: {
                  $gte: startDate,
                  $lte: endDate,
                },
              },
            },
            {
              $count: "count",
            },
          ]),

          User.aggregate([
            {
              $match: {
                is_disabled: true,
                created_at: {
                  $gte: previousStartDate,
                  $lte: previousEndDate,
                },
              },
            },
            {
              $count: "count",
            },
          ]),

          // Active Users
          User.aggregate([
            {
              $match: {
                is_disabled: false,
                created_at: {
                  $gte: startDate,
                  $lte: endDate,
                },
              },
            },
            {
              $count: "count",
            },
          ]),

          User.aggregate([
            {
              $match: {
                is_disabled: false,
                created_at: {
                  $gte: previousStartDate,
                  $lte: previousEndDate,
                },
              },
            },
            {
              $count: "count",
            },
          ]),

          // Pending KYC (unique users)
          UserKyc.aggregate([
            {
              $match: {
                status: KycStatus.PENDING,
                created_at: {
                  $gte: startDate,
                  $lte: endDate,
                },
              },
            },
            {
              $group: {
                _id: "$user",
              },
            },
            {
              $count: "count",
            },
          ]),

          UserKyc.aggregate([
            {
              $match: {
                status: KycStatus.PENDING,
                created_at: {
                  $gte: previousStartDate,
                  $lte: previousEndDate,
                },
              },
            },
            {
              $group: {
                _id: "$user",
              },
            },
            {
              $count: "count",
            },
          ]),
        ]);

        const calculateGrowth = (current: number, previous: number) => {
          if (previous === 0) {
            return current > 0 ? 100 : 0;
          }

          return Number((((current - previous) / previous) * 100).toFixed(2));
        };

        const totalTraders = currentTotalTraders[0]?.count || 0;

        const previousTotal = previousTotalTraders[0]?.count || 0;

        const suspended = currentSuspended[0]?.count || 0;

        const previousSuspendedCount = previousSuspended[0]?.count || 0;

        const active = currentActive[0]?.count || 0;

        const previousActiveCount = previousActive[0]?.count || 0;

        const pendingKyc = currentPendingKyc[0]?.count || 0;

        const previousPendingKycCount = previousPendingKyc[0]?.count || 0;

        return sendSuccess({
          res,
          message: "User summary fetched successfully",
          data: {
            total_traders: {
              count: totalTraders,
              value: totalTraders,
              growth: calculateGrowth(totalTraders, previousTotal),
            },

            suspended: {
              count: suspended,
              value: suspended,
              growth: calculateGrowth(suspended, previousSuspendedCount),
            },

            active: {
              count: active,
              value: active,
              growth: calculateGrowth(active, previousActiveCount),
            },

            pending_kyc: {
              count: pendingKyc,
              value: pendingKyc,
              growth: calculateGrowth(pendingKyc, previousPendingKycCount),
            },
          },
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

export default new UserController();
