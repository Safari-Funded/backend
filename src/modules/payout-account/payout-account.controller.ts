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
import httpStatus from "http-status";
import mongoose, { QueryFilter } from "mongoose";

import {
  PayoutAccountType,
  CryptoNetwork,
  CryptoCurrency,
  IUserPayoutAccount,
} from "./models";
import payoutAccountService from "./payout-account.service";
import { ManagerRequest } from "../manager/manager.guard";

export class PayoutAccountController {
  createPayoutAccount = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      const userId = req.user!._id;

      const body = z
        .object({
          type: z.nativeEnum(PayoutAccountType),
          is_default: z.boolean().optional(),
          bank: z
            .object({
              bank_name: z.string().min(1),
              bank_code: z.string().optional(),
              account_number: z.string().min(1),
              account_name: z.string().min(1),
              currency: z.string().min(1),
              iban: z.string().optional(),
              swift_code: z.string().optional(),
              routing_number: z.string().optional(),
            })
            .optional(),

          crypto: z
            .object({
              network: z.nativeEnum(CryptoNetwork),
              currency: z
                .nativeEnum(CryptoCurrency)
                .default(CryptoCurrency.USDT),
              wallet_address: z.string().min(1),
            })
            .optional(),
        })
        .parse(req.body);

      if (body.type === PayoutAccountType.BANK && !body.bank) {
        throw new ApplicationError(
          "Bank details required",
          httpStatus.BAD_REQUEST,
        );
      }

      if (body.type === PayoutAccountType.CRYPTO && !body.crypto) {
        throw new ApplicationError(
          "Crypto details required",
          httpStatus.BAD_REQUEST,
        );
      }

      const session = await mongoose.startSession();

      try {
        const result = await session.withTransaction(async () => {
          const existingAccounts =
            await payoutAccountService.getUserPayoutAccounts(userId.toString());

          const isFirst = existingAccounts.length === 0;

          const shouldBeDefault = isFirst || body.is_default;
          if (shouldBeDefault) {
            await payoutAccountService.updateMultiplePayoutAccount(
              { user: userId },
              { is_default: false },
              session,
            );
          }

          const account = await payoutAccountService.createPayoutAccount(
            {
              user: userId,
              type: body.type,
              is_default: shouldBeDefault,
              bank: body.bank,
              crypto: body.crypto,
            },
            session,
          );

          return account;
        });

        return sendSuccess({
          res,
          message: "Payout account created successfully",
          data: result,
        });
      } catch (error) {
        return sendError({ res, error });
      } finally {
        session.endSession();
      }
    },
  );

  getMyPayoutAccounts = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      try {
        const userId = req.user!._id;
        const query = paginationSchema.parse(req.query);
        const filters: QueryFilter<IUserPayoutAccount> = {
          user: userId,
        };

        const result = await payoutAccountService.getPayoutAccounts(
          filters,
          query,
        );

        return sendSuccess({
          res,
          message: "Payout accounts fetched",
          data: result,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
  setDefaultPayoutAccount = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      try {
        const userId = req.user!._id;

        const params = z
          .object({
            account_id: z.string().min(1),
          })
          .parse(req.params);

        const account = await payoutAccountService.setDefaultPayoutAccount(
          userId.toString(),
          params.account_id,
        );

        return sendSuccess({
          res,
          message: "Default payout account updated",
          data: account,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );

  deletePayoutAccount = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      try {
        const userId = req.user!._id;

        const { account_id } = z
          .object({
            account_id: z.string().min(1),
          })
          .parse(req.params);

        const account = await payoutAccountService.getPayoutAccount({
          _id: account_id,
          user: userId,
        });

        if (!account) {
          throw new ApplicationError(
            "Payout account not found",
            httpStatus.NOT_FOUND,
          );
        }

        if (account.is_default) {
          throw new ApplicationError(
            "Default payout account cannot be deleted. Set another account as default first.",
            httpStatus.BAD_REQUEST,
          );
        }

        await payoutAccountService.deletePayoutAccount({
          _id: account_id,
          user: userId,
        });

        return sendSuccess({
          res,
          message: "Payout account deleted",
          data: null,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );

  getPayoutAccounts = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const query = paginationSchema.parse(req.query);
        const filters: QueryFilter<IUserPayoutAccount> = {};
        if (query.user_id) filters.user = query.user_id;
        const result = await payoutAccountService.getPayoutAccounts(
          filters,
          query,
        );

        return sendSuccess({
          res,
          message: "Payout accounts fetched",
          data: result,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
}

export default new PayoutAccountController();
