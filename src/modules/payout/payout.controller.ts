import { UserRequest } from "../../middlewares";
import {
  ApplicationError,
  exportQueue,
  paginationSchema,
  sendError,
  sendSuccess,
  useAsyncHandler,
  usePaginate,
} from "../../handlers";
import { Response } from "express";
import z from "zod";
import challengeService from "../challenge/challenge.service";
import { ChallengePhases } from "../challenge/types";
import { ChallengeAccountStatus, IChallengeAccount } from "../challenge/models";
import httpStatus from "http-status";
import payoutAccountService from "../payout-account/payout-account.service";
import kycService from "../kyc/kyc.service";
import payoutService from "./payout.service";
import { PayoutStatus } from "./models";
import {
  addDays,
  differenceInDays,
  differenceInMilliseconds,
  endOfDay,
  endOfMonth,
  format,
  isBefore,
  startOfDay,
  startOfMonth,
  subMilliseconds,
} from "date-fns";
import matchtradeService from "../shared/matchtrade/matchtrade.service";
import { MatchTradeAccountStatus } from "../shared/matchtrade/types";
import ChallengeAccount from "../challenge/models/challenge-account.model";
import Payout, { IPayout } from "./models/payout.model";
import mongoose, { QueryFilter, Types } from "mongoose";
import { MIN_WITHDRAWAL_AMOUNT } from "./constants";
import { formatCurrency, objectIdSchema } from "../../helpers";
import authService from "../auth/auth.service";
import { ManagerRequest } from "../manager/manager.guard";
import User from "../user/models/user.model";
import notificationService from "../notification/notification.service";
import { NotificationType } from "../notification/models";
import certificateService from "../certificate/certificate.service";
import { CertificateType } from "../certificate/models";

export class PayoutController {
  requestPayout = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      const payoutRequestSchema = z.object({
        password: z
          .string()
          .min(8, "Password must be at least 8 characters long"),
        challenge_account: objectIdSchema,
        payout_account: objectIdSchema,
        amount_requested: z
          .number()
          .int("Amount must be a whole number")
          .min(
            MIN_WITHDRAWAL_AMOUNT,
            `Minimum payout request is $${MIN_WITHDRAWAL_AMOUNT}`,
          ),
      });

      const payload = payoutRequestSchema.parse(req.body);

      const userId = String(req.user!._id);
      await authService.isPasswordValid({
        userId,
        password: payload.password,
      });

      const isKycCompleted = await kycService.isKycCompleted(userId);

      if (!isKycCompleted) {
        throw new ApplicationError(
          "Please complete KYC before requesting payout",
          httpStatus.BAD_REQUEST,
        );
      }

      const tradingAccount = await challengeService.getChallengeAccount({
        _id: payload.challenge_account,
        user: userId,
        status: ChallengeAccountStatus.ACTIVE,
        phase: ChallengePhases.FUNDED,
      });

      if (!tradingAccount) {
        throw new ApplicationError(
          "Challenge Account not available for payout",
          httpStatus.NOT_FOUND,
        );
      }

      const payoutAccount = await payoutAccountService.getPayoutAccount({
        _id: payload.payout_account,
        user: userId,
      });

      if (!payoutAccount) {
        throw new ApplicationError(
          "Payout account not found",
          httpStatus.NOT_FOUND,
        );
      }

      const challengeType = await challengeService.getChallengeType({
        _id: tradingAccount.challenge_type._id,
      });

      if (
        !challengeType ||
        !challengeType.withdrawal_cycle ||
        !challengeType.profit_split
      ) {
        throw new ApplicationError(
          "Unable to request payout",
          httpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      if (tradingAccount.days_traded < 3) {
        throw new ApplicationError(
          "You need to trade for at least 3 days before you can request payout",
          httpStatus.BAD_REQUEST,
        );
      }

      const existingPayout = await Payout.findOne({
        user: userId,
        status: {
          $in: [
            PayoutStatus.PENDING,
            PayoutStatus.APPROVED,
            PayoutStatus.PROCESSING,
            PayoutStatus.COMPLETED,
          ],
        },
      }).sort({
        created_at: -1,
      });
      if (existingPayout) {
        if (
          [
            PayoutStatus.PENDING,
            PayoutStatus.APPROVED,
            PayoutStatus.PROCESSING,
          ].includes(existingPayout.status)
        ) {
          throw new ApplicationError(
            "You have a pending payout request",
            httpStatus.BAD_REQUEST,
          );
        }

        if (
          existingPayout.status === PayoutStatus.COMPLETED &&
          existingPayout.processed_at
        ) {
          const nextEligibleDate = addDays(
            existingPayout.processed_at,
            challengeType.withdrawal_cycle,
          );

          if (isBefore(new Date(), nextEligibleDate)) {
            throw new ApplicationError(
              "You are not eligible for another payout yet",
              httpStatus.BAD_REQUEST,
            );
          }
        }
      }
      const fundedAt = tradingAccount.funded_at;
      if (!fundedAt) {
        throw new ApplicationError(
          "Trading account is not eligible for payout",
          httpStatus.BAD_REQUEST,
        );
      }
      const payoutEligibleDate = addDays(
        fundedAt,
        challengeType.withdrawal_cycle,
      );
      if (isBefore(new Date(), payoutEligibleDate)) {
        throw new ApplicationError(
          `You can request payout after ${format(
            payoutEligibleDate,
            "yyyy-MM-dd",
          )}`,
          httpStatus.BAD_REQUEST,
        );
      }

      const mtrAccountWithFinance =
        await matchtradeService.getTradingAccountByLogin(tradingAccount.login);
      if (!mtrAccountWithFinance) {
        throw new ApplicationError(
          "Could not request payout at this time",
          httpStatus.BAD_REQUEST,
        );
      }
      const balance = mtrAccountWithFinance.financeInfo.balance;
      const grossProfit = balance - tradingAccount.starting_balance;

      if (grossProfit <= 0) {
        throw new ApplicationError(
          "No available profit for payout",
          httpStatus.BAD_REQUEST,
        );
      }
      if (payload.amount_requested > grossProfit) {
        throw new ApplicationError(
          `Requested amount exceeds available profit. Maximum available: $${grossProfit.toFixed(2)}`,
          httpStatus.BAD_REQUEST,
        );
      }

      const userShare = (grossProfit * challengeType.profit_split) / 100;
      const platformShare = grossProfit - userShare;
      await matchtradeService.manualWithdrawal({
        accountUuid: tradingAccount.mtr_uuid,
        amount: grossProfit,
      });
      const payout = await payoutService.createPayout({
        user: req.user!._id,
        payout_account: payoutAccount._id,
        challenge_account: tradingAccount._id,
        gross_profit: grossProfit,
        profit_split: challengeType.profit_split,
        platform_share: platformShare,
        user_share: userShare,
        payout_amount: userShare,
        currency: "USD",
        payout_account_snapshot: {
          type: payoutAccount.type,
          ...(payoutAccount.bank && {
            bank: {
              bank_name: payoutAccount.bank.bank_name,
              account_number: payoutAccount.bank.account_number,
              account_name: payoutAccount.bank.account_name,
              currency: payoutAccount.bank.currency,
            },
          }),
          ...(payoutAccount.crypto && {
            crypto: {
              currency: payoutAccount.crypto.currency,
              network: payoutAccount.crypto.network,
              wallet_address: payoutAccount.crypto.wallet_address,
            },
          }),
        },
        status: PayoutStatus.PENDING,
      });
      return sendSuccess({
        res,
        message: "Payout Request Successful",
        data: payout,
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });
  getPayoutSummary = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      try {
        const userId = req.user!._id;
        const now = new Date();

        const fundedAccounts = await ChallengeAccount.find({
          status: ChallengeAccountStatus.ACTIVE,
          user: userId,
          phase: ChallengePhases.FUNDED,
        })
          .populate({
            path: "challenge_type",
            select: "withdrawal_cycle",
          })
          .select("challenge_type funded_at balance starting_balance")
          .lean();

        const accountIds = fundedAccounts.map((account) => account._id);

        const [totalWithdrawnResult, latestPayouts] = await Promise.all([
          Payout.aggregate([
            {
              $match: {
                user: userId,
                status: PayoutStatus.COMPLETED,
              },
            },
            {
              $group: {
                _id: null,
                total: {
                  $sum: "$payout_amount",
                },
              },
            },
          ]),

          Payout.aggregate([
            {
              $match: {
                user: userId,
                challenge_account: {
                  $in: accountIds,
                },
                status: {
                  $in: [
                    PayoutStatus.PENDING,
                    PayoutStatus.APPROVED,
                    PayoutStatus.PROCESSING,
                    PayoutStatus.COMPLETED,
                  ],
                },
              },
            },
            {
              $sort: {
                created_at: -1,
              },
            },
            {
              $group: {
                _id: "$challenge_account",
                processed_at: {
                  $first: "$processed_at",
                },
              },
            },
          ]),
        ]);

        const payoutMap = new Map(
          latestPayouts.map((payout) => [String(payout._id), payout]),
        );

        let eligibleAccounts = 0;
        let totalAvailableProfit = 0;
        let nextEligibleDate: Date | null = null;

        for (const account of fundedAccounts) {
          const challengeType = account.challenge_type as {
            withdrawal_cycle: number;
          };

          const latestPayout = payoutMap.get(String(account._id));

          const eligibleDate = latestPayout?.processed_at
            ? addDays(latestPayout.processed_at, challengeType.withdrawal_cycle)
            : account.funded_at
              ? addDays(account.funded_at, challengeType.withdrawal_cycle)
              : null;

          if (!eligibleDate) continue;

          const normalizedDate = isBefore(eligibleDate, now)
            ? now
            : eligibleDate;

          if (!nextEligibleDate || normalizedDate < nextEligibleDate) {
            nextEligibleDate = normalizedDate;
          }

          if (!isBefore(now, eligibleDate)) {
            eligibleAccounts++;

            const profit = account.balance - account.starting_balance;

            if (profit > 0) {
              totalAvailableProfit += profit;
            }
          }
        }

        return sendSuccess({
          res,
          message: "Payout summary fetched successfully",
          data: {
            eligible_accounts: {
              eligible: eligibleAccounts,
              total: fundedAccounts.length,
            },
            total_available_profit: totalAvailableProfit,
            next_eligible_date: nextEligibleDate,
            total_withdrawn: totalWithdrawnResult[0]?.total ?? 0,
          },
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
  getPayoutHistory = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      try {
        const query = paginationSchema
          .extend({
            status: z.nativeEnum(PayoutStatus).optional(),
            challenge_account: objectIdSchema.optional(),
          })
          .parse(req.query);
        const user = req.user!._id;
        const filters: QueryFilter<IPayout> = {
          user,
        };
        if (query.challenge_account) {
          if (!Types.ObjectId.isValid(query.challenge_account)) {
            throw new ApplicationError(
              "Invalid challenge account ID",
              httpStatus.BAD_REQUEST,
            );
          }

          filters.challenge_account = new Types.ObjectId(
            query.challenge_account,
          );
        }
        if (query.status) filters.status = query.status;

        const result = await payoutService.getPayouts(filters, query);
        return sendSuccess({
          res,
          message: "Payout History Fetched",
          data: result,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
  getEligibleAccounts = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      try {
        const query = paginationSchema.parse(req.query);
        const user = req.user!._id;

        const filters: QueryFilter<IChallengeAccount> = {
          user,
          status: ChallengeAccountStatus.ACTIVE,
          phase: ChallengePhases.FUNDED,
        };

        const result = await challengeService.getAllChallengeAccounts(
          filters,
          query,
        );

        const accountIds = result.items.map((account) => account._id);

        const latestPayouts = await Payout.aggregate([
          {
            $match: {
              user,
              challenge_account: {
                $in: accountIds,
              },
              status: PayoutStatus.COMPLETED,
            },
          },
          {
            $sort: {
              created_at: -1,
            },
          },
          {
            $group: {
              _id: "$challenge_account",
              last_payout_date: {
                $first: "$processed_at",
              },
            },
          },
        ]);

        const payoutMap = new Map(
          latestPayouts.map((payout) => [
            String(payout._id),
            payout.last_payout_date,
          ]),
        );
        return sendSuccess({
          res,
          message: "Eligible Accounts Fetched",
          data: {
            ...result,
            items: result.items.map((account) => {
              const lastPayoutDate = payoutMap.get(String(account._id)) ?? null;
              const calculatedEligibilityDate = account.funded_at
                ? addDays(lastPayoutDate ?? account.funded_at, 14)
                : null;
              const today = new Date();
              const eligibilityDate =
                calculatedEligibilityDate &&
                isBefore(calculatedEligibilityDate, today)
                  ? today
                  : calculatedEligibilityDate;
              const isEligible = Boolean(
                calculatedEligibilityDate &&
                !isBefore(today, calculatedEligibilityDate),
              );
              return {
                ...account.toObject(),
                last_payout_date: lastPayoutDate,
                eligibility_date: eligibilityDate,
                is_eligible: isEligible,
              };
            }),
          },
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );

  getManagerPayoutSummary = useAsyncHandler(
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
          currentPending,
          previousPending,

          currentApproved,
          previousApproved,

          currentRejected,
          previousRejected,

          currentPaidOut,
          previousPaidOut,
        ] = await Promise.all([
          // Pending
          Payout.aggregate([
            {
              $match: {
                status: PayoutStatus.PENDING,
                created_at: {
                  $gte: startDate,
                  $lte: endDate,
                },
              },
            },
            {
              $group: {
                _id: null,
                count: {
                  $sum: 1,
                },
                value: {
                  $sum: "$payout_amount",
                },
              },
            },
          ]),

          Payout.aggregate([
            {
              $match: {
                status: PayoutStatus.PENDING,
                created_at: {
                  $gte: previousStartDate,
                  $lte: previousEndDate,
                },
              },
            },
            {
              $group: {
                _id: null,
                count: {
                  $sum: 1,
                },
                value: {
                  $sum: "$payout_amount",
                },
              },
            },
          ]),

          // Approved
          Payout.aggregate([
            {
              $match: {
                status: PayoutStatus.APPROVED,
                created_at: {
                  $gte: startDate,
                  $lte: endDate,
                },
              },
            },
            {
              $group: {
                _id: null,
                count: {
                  $sum: 1,
                },
                value: {
                  $sum: "$payout_amount",
                },
              },
            },
          ]),

          Payout.aggregate([
            {
              $match: {
                status: PayoutStatus.APPROVED,
                created_at: {
                  $gte: previousStartDate,
                  $lte: previousEndDate,
                },
              },
            },
            {
              $group: {
                _id: null,
                count: {
                  $sum: 1,
                },
                value: {
                  $sum: "$payout_amount",
                },
              },
            },
          ]),

          // Rejected
          Payout.aggregate([
            {
              $match: {
                status: PayoutStatus.REJECTED,
                created_at: {
                  $gte: startDate,
                  $lte: endDate,
                },
              },
            },
            {
              $group: {
                _id: null,
                count: {
                  $sum: 1,
                },
                value: {
                  $sum: "$payout_amount",
                },
              },
            },
          ]),

          Payout.aggregate([
            {
              $match: {
                status: PayoutStatus.REJECTED,
                created_at: {
                  $gte: previousStartDate,
                  $lte: previousEndDate,
                },
              },
            },
            {
              $group: {
                _id: null,
                count: {
                  $sum: 1,
                },
                value: {
                  $sum: "$payout_amount",
                },
              },
            },
          ]),

          // Completed / Paid Out
          Payout.aggregate([
            {
              $match: {
                status: PayoutStatus.COMPLETED,
                created_at: {
                  $gte: startDate,
                  $lte: endDate,
                },
              },
            },
            {
              $group: {
                _id: null,
                count: {
                  $sum: 1,
                },
                value: {
                  $sum: "$payout_amount",
                },
              },
            },
          ]),

          Payout.aggregate([
            {
              $match: {
                status: PayoutStatus.COMPLETED,
                created_at: {
                  $gte: previousStartDate,
                  $lte: previousEndDate,
                },
              },
            },
            {
              $group: {
                _id: null,
                count: {
                  $sum: 1,
                },
                value: {
                  $sum: "$payout_amount",
                },
              },
            },
          ]),
        ]);

        const calculateGrowth = (current: number, previous: number) => {
          if (previous === 0) {
            return current > 0 ? 100 : 0;
          }

          return Number((((current - previous) / previous) * 100).toFixed(2));
        };

        const pending = currentPending[0] || {
          count: 0,
          value: 0,
        };

        const previousPendingData = previousPending[0] || {
          count: 0,
          value: 0,
        };

        const approved = currentApproved[0] || {
          count: 0,
          value: 0,
        };

        const previousApprovedData = previousApproved[0] || {
          count: 0,
          value: 0,
        };

        const rejected = currentRejected[0] || {
          count: 0,
          value: 0,
        };

        const previousRejectedData = previousRejected[0] || {
          count: 0,
          value: 0,
        };

        const paidOut = currentPaidOut[0] || {
          count: 0,
          value: 0,
        };

        const previousPaidOutData = previousPaidOut[0] || {
          count: 0,
          value: 0,
        };

        return sendSuccess({
          res,
          message: "Payout summary fetched successfully",
          data: {
            pending: {
              count: pending.count,
              value: pending.value,
              growth: calculateGrowth(pending.value, previousPendingData.value),
            },

            approved: {
              count: approved.count,
              value: approved.value,
              growth: calculateGrowth(
                approved.value,
                previousApprovedData.value,
              ),
            },

            rejected: {
              count: rejected.count,
              value: rejected.value,
              growth: calculateGrowth(
                rejected.value,
                previousRejectedData.value,
              ),
            },

            amount_paid_out: {
              count: paidOut.count,
              value: paidOut.value,
              growth: calculateGrowth(paidOut.value, previousPaidOutData.value),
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
  getPayoutBreakdown = useAsyncHandler(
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

        const [breakdown] = await Payout.aggregate([
          {
            $match: {
              status: PayoutStatus.PENDING,
              created_at: {
                $gte: startDate,
                $lte: endDate,
              },
            },
          },
          {
            $group: {
              _id: "$payout_account_snapshot.type",
              count: {
                $sum: 1,
              },
              value: {
                $sum: "$payout_amount",
              },
            },
          },
        ]);

        const result = await Payout.aggregate([
          {
            $match: {
              status: PayoutStatus.PENDING,
              created_at: {
                $gte: startDate,
                $lte: endDate,
              },
            },
          },
          {
            $group: {
              _id: "$payout_account_snapshot.type",
              count: {
                $sum: 1,
              },
              value: {
                $sum: "$payout_amount",
              },
            },
          },
        ]);

        const bank = result.find((item) => item._id === "bank") || {
          count: 0,
          value: 0,
        };

        const crypto = result.find((item) => item._id === "crypto") || {
          count: 0,
          value: 0,
        };

        const total = {
          count: bank.count + crypto.count,
          value: bank.value + crypto.value,
        };

        return sendSuccess({
          res,
          message: "Payout breakdown fetched successfully",
          data: {
            bank: {
              count: bank.count,
              value: bank.value,
            },
            crypto: {
              count: crypto.count,
              value: crypto.value,
            },
            total,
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
  getPayouts = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    try {
      const querySchema = paginationSchema.extend({
        status: z.nativeEnum(PayoutStatus).optional(),
      });

      const {
        user_id,
        status,
        start_date,
        end_date,
        search,
        is_export,
        ...options
      } = querySchema.parse(req.query);

      const filters: QueryFilter<IPayout> = {};

      if (user_id) {
        filters.user = user_id;
      }

      if (status) {
        filters.status = status;
      }

      if (start_date || end_date) {
        filters.created_at = {};

        if (start_date) {
          filters.created_at.$gte = startOfDay(new Date(start_date));
        }

        if (end_date) {
          filters.created_at.$lte = endOfDay(new Date(end_date));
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
        await exportQueue.add("payouts", {
          email: req.manager!.email,
          subject: "Payout Export",
          model: "Payout",
          fileName: "Payout",
          filter: filters,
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
              header: "Challenge Account",
              key: "challenge_account.login",
            },
            {
              header: "Account Size",
              key: "challenge_account.starting_balance",
              formatter: (val) => formatCurrency(val),
            },
            {
              header: "Gross Profit",
              key: "gross_profit",
            },
            {
              header: "Profit Split",
              key: "profit_split",
            },
            {
              header: "User Share",
              key: "user_share",
            },
            {
              header: "Platform Share",
              key: "platform_share",
            },
            {
              header: "Status",
              key: "status",
            },
            {
              header: "Date",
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
      const result = await usePaginate<IPayout>({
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
          ],
        },
      });

      return sendSuccess({
        res,
        message: "Payouts fetched",
        data: result,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  updatePayout = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    const session = await mongoose.startSession();

    try {
      const { payout_id } = z
        .object({
          payout_id: objectIdSchema,
        })
        .parse(req.params);

      const schema = z.object({
        status: z.nativeEnum(PayoutStatus),
        transaction_reference: z.string().optional(),
        failure_reason: z.string().optional(),
      });

      const { status, transaction_reference, failure_reason } = schema.parse(
        req.body,
      );

      session.startTransaction();

      const payout = await Payout.findById(payout_id)
        .populate("user")
        .populate<{ challenge_account: IChallengeAccount }>("challenge_account")
        .session(session);

      if (!payout) {
        throw new ApplicationError("Payout not found", httpStatus.NOT_FOUND);
      }

      const update: Partial<IPayout> = {
        status,
      };

      if (status === PayoutStatus.APPROVED) {
        update.approved_at = new Date();
      }

      if (status === PayoutStatus.COMPLETED) {
        update.processed_at = new Date();

        if (transaction_reference) {
          update.transaction_reference = transaction_reference;
        }

        await certificateService.createCertificateAsync(
          {
            user: payout.user._id,
            challenge_account: payout.challenge_account._id,
            payout: payout._id,
            type: CertificateType.PAYOUT,
            issued_at: new Date(),
          },
          session,
        );
      }

      if (status === PayoutStatus.REJECTED) {
        if (!failure_reason) {
          throw new ApplicationError(
            "Failure reason is required when rejecting payout",
            httpStatus.BAD_REQUEST,
          );
        }

        update.failure_reason = failure_reason;
      }

      if (status === PayoutStatus.FAILED) {
        update.failure_reason = failure_reason || "Payout failed";
      }

      const updatedPayout = await Payout.findByIdAndUpdate(payout_id, update, {
        returnDocument: "after",
        session,
      })
        .populate("user")
        .populate<{ challenge_account: IChallengeAccount }>(
          "challenge_account",
        );

      if (!updatedPayout) {
        throw new ApplicationError(
          "Failed to update payout",
          httpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      await session.commitTransaction();

      notificationService.recordNotification({
        user: updatedPayout.user._id.toString(),
        type: NotificationType.PAYOUT,
        title: "Your Payout status has changed",
        message: `Your Payout status has been updated to ${status}`,
        meta: {
          payout_id: updatedPayout._id.toString(),
          status,
          challenge_account_id: updatedPayout.challenge_account._id,
          failure_reason: update.failure_reason || null,
        },
        broadcast: true,
      });

      return sendSuccess({
        res,
        message: "Payout updated successfully",
        data: updatedPayout,
      });
    } catch (error) {
      await session.abortTransaction();

      return sendError({
        res,
        error,
      });
    } finally {
      session.endSession();
    }
  });
  getPayout = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    try {
      const { payout_id } = z
        .object({
          payout_id: objectIdSchema,
        })
        .parse(req.params);

      const payout = await Payout.findById(payout_id)
        .populate({
          path: "user",
        })
        .populate({
          path: "payout_account",
        })
        .populate({
          path: "challenge_account",
          populate: {
            path: "challenge_type",
            select: "name account_size phases",
          },
        });

      if (!payout) {
        throw new ApplicationError("Payout not found", httpStatus.NOT_FOUND);
      }

      return sendSuccess({
        res,
        message: "Payout fetched successfully",
        data: payout,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
}
export default new PayoutController();
