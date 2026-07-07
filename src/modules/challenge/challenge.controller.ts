import { Request, Response } from "express";
import mongoose, { QueryFilter } from "mongoose";
import z from "zod";
import httpStatus from "http-status";

import {
  ApplicationError,
  paginationSchema,
  sendError,
  sendSuccess,
  useAsyncHandler,
} from "../../handlers";

import challengeService from "./challenge.service";
import {
  ChallengeAccountStatus,
  IChallengeAccount,
  IChallengeType,
} from "./models";
import { ChallengeGroup, ChallengePhases } from "./types";
import { UserRequest } from "../../middlewares";
import matchtradeService from "../shared/matchtrade/matchtrade.service";
import { ManagerRequest } from "../manager/manager.guard";
import User from "../user/models/user.model";
import { objectIdSchema } from "../../helpers";

export class ChallengeController {
  createChallengeType = useAsyncHandler(async (req: Request, res: Response) => {
    const session = await mongoose.startSession();

    try {
      const schema = z
        .object({
          name: z.string().min(1),
          group: z.nativeEnum(ChallengeGroup),
          phase_count: z.number().int().min(1),
          phases: z
            .array(
              z.object({
                phase: z.nativeEnum(ChallengePhases),
                daily_drawdown: z.number().min(0),
                max_drawdown: z.number().min(0),
                profit_target: z.number().min(0),
                min_trading_days: z.number().int().min(0),
              }),
            )
            .min(1),
          profit_split: z.number().min(0).max(100),
          withdrawal_cycle: z.number().int().min(1),
          price_config: z
            .array(
              z.object({
                account_size: z.number(),
                fee: z.number().min(0),
              }),
            )
            .min(1),
          is_active: z.boolean().optional(),
        })
        .refine((data) => data.phases.length === data.phase_count, {
          message: "phases must match phase_count",
          path: ["phases"],
        });

      const body = schema.parse(req.body);

      const result = await session.withTransaction(async () => {
        const existing = await challengeService.getChallengeType({
          name: body.name,
        });

        if (existing) {
          throw new ApplicationError(
            "Challenge type already exists",
            httpStatus.CONFLICT,
          );
        }

        const challenge = await challengeService.createChallengeType(
          {
            name: body.name,
            group: body.group,
            phase_count: body.phase_count,
            phases: body.phases,
            profit_split: body.profit_split,
            withdrawal_cycle: body.withdrawal_cycle,
            price_config: body.price_config,
            is_active: body.is_active ?? true,
          } as IChallengeType,
          session,
        );

        return challenge;
      });

      return sendSuccess({
        res,
        message: "Challenge type created successfully",
        data: result,
      });
    } catch (error) {
      return sendError({ res, error });
    } finally {
      session.endSession();
    }
  });
  getChallengeTypes = useAsyncHandler(async (req: Request, res: Response) => {
    try {
      const query = paginationSchema.parse(req.query);
      const result = await challengeService.getAllChallengeTypes({}, query);
      return sendSuccess({
        res,
        message: "Challenge Types Retrieved",
        data: result,
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });
  getChallengeAccounts = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      try {
        const query = paginationSchema.parse(req.query);
        const filters: QueryFilter<IChallengeAccount> = {
          user: req.user!._id,
        };
        const result = await challengeService.getAllChallengeAccounts(
          filters,
          query,
        );
        return sendSuccess({
          res,
          message: "Challenge Accounts Retrieved",
          data: result,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
  getChallengeAccount = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      try {
        const params = z
          .object({
            account_id: z.string().min(1),
          })
          .parse(req.params);
        const filters: QueryFilter<IChallengeAccount> = {
          user: req.user!._id,
          _id: params.account_id,
        };
        const result = await challengeService.getChallengeAccount(filters);
        if (!result) {
          throw new ApplicationError("Account not found", httpStatus.NOT_FOUND);
        }
        return sendSuccess({
          res,
          message: "Challenge Account Retrieved",
          data: result,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
  getChallengeAccountByLogin = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      try {
        const params = z
          .object({
            login: z.string().min(1),
          })
          .parse(req.params);
        const filters: QueryFilter<IChallengeAccount> = {
          user: req.user!._id,
          login: Number(params.login),
        };
        const result = await challengeService.getChallengeAccount(filters);
        if (!result) {
          throw new ApplicationError("Account not found", httpStatus.NOT_FOUND);
        }
        return sendSuccess({
          res,
          message: "Challenge Account Retrieved",
          data: result,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
  getManagerChallengeAccounts = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const querySchema = paginationSchema.extend({
          status: z.nativeEnum(ChallengeAccountStatus).optional(),
          phase: z.nativeEnum(ChallengePhases).optional(),
          challenge_type: objectIdSchema.optional(),
          starting_balance: z.coerce.number().optional(),
          is_ready_for_evaluation: z.coerce.boolean().optional(),
        });

        const {
          user_id,
          status,
          phase,
          challenge_type,
          starting_balance,
          search,
          start_date,
          end_date,
          is_ready_for_evaluation,
          ...options
        } = querySchema.parse(req.query);

        const filters: QueryFilter<IChallengeAccount> = {};

        if (user_id) {
          filters.user = user_id;
        }

        if (status) {
          filters.status = status;
        }

        if (phase) {
          filters.phase = phase;
        }

        if (challenge_type) {
          filters.challenge_type = challenge_type;
        }

        if (starting_balance !== undefined) {
          filters.starting_balance = starting_balance;
        }

        if (is_ready_for_evaluation !== undefined) {
          filters.is_ready_for_evaluation = is_ready_for_evaluation;
        }

        if (start_date || end_date) {
          filters.created_at = {};

          if (start_date) {
            filters.created_at.$gte = new Date(start_date);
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
          }

          if (!isNaN(Number(search))) {
            searchFilters.push({
              login: Number(search),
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

        const result = await challengeService.getAllChallengeAccounts(
          filters,
          options,
        );

        return sendSuccess({
          res,
          message: "Challenge Accounts Retrieved",
          data: result,
        });
      } catch (error) {
        return sendError({
          res,
          error,
        });
      }
    },
  );
  getManagerChallengeAccount = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      try {
        const params = z
          .object({
            account_id: z.string().min(1),
          })
          .parse(req.params);
        const filters: QueryFilter<IChallengeAccount> = {
          _id: params.account_id,
        };
        const result = await challengeService.getChallengeAccount(filters);
        if (!result) {
          throw new ApplicationError("Account not found", httpStatus.NOT_FOUND);
        }
        return sendSuccess({
          res,
          message: "Challenge Account Retrieved",
          data: result,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
}

export default new ChallengeController();
