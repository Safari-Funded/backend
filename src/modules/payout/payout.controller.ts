import { UserRequest } from "../../middlewares";
import {
  ApplicationError,
  paginationSchema,
  sendError,
  sendSuccess,
  useAsyncHandler,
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
  format,
  isBefore,
  startOfDay,
} from "date-fns";
import matchtradeService from "../shared/matchtrade/matchtrade.service";
import { MatchTradeAccountStatus } from "../shared/matchtrade/types";
import ChallengeAccount from "../challenge/models/challenge-account.model";
import Payout, { IPayout } from "./models/payout.model";
import { QueryFilter, Types } from "mongoose";
import { MIN_WITHDRAWAL_AMOUNT } from "./constants";
import { objectIdSchema } from "../../helpers";
import authService from "../auth/auth.service";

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

      console.log({ existingPayout });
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

      const userShare =
        (payload.amount_requested * challengeType.profit_split) / 100;
      const platformShare = payload.amount_requested - userShare;
      const payout = await payoutService.createPayout({
        user: req.user!._id,
        payout_account: payoutAccount._id,
        challenge_account: tradingAccount._id,
        gross_profit: payload.amount_requested,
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
}
export default new PayoutController();
