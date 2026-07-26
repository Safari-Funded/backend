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
import { humanizeText, objectIdSchema } from "../../helpers";
import ChallengeAccount from "./models/challenge-account.model";
import { MatchTradeAccountState } from "../shared/matchtrade/types";
import ChallengeType from "./models/challenge-types.model";
import notificationService from "../notification/notification.service";
import { NotificationType } from "../notification/models";
import { endOfDay, startOfDay } from "date-fns";
import certificateService from "../certificate/certificate.service";
import { CertificateType } from "../certificate/models";

export class ChallengeController {
  createChallengeType = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      const session = await mongoose.startSession();

      try {
        const schema = z
          .object({
            name: z.string().min(1),
            description: z.string().min(1).optional(),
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
              description: body.description,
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
    },
  );
  updateChallengeType = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      const session = await mongoose.startSession();

      try {
        const paramsSchema = z.object({
          challenge_type_id: objectIdSchema,
        });

        const bodySchema = z
          .object({
            name: z.string().min(1).optional(),
            description: z.string().min(1).optional(),
            group: z.nativeEnum(ChallengeGroup).optional(),
            phase_count: z.number().int().min(1).optional(),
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
              .min(1)
              .optional(),
            profit_split: z.number().min(0).max(100).optional(),
            withdrawal_cycle: z.number().int().min(1).optional(),
            price_config: z
              .array(
                z.object({
                  account_size: z.number(),
                  fee: z.number().min(0),
                }),
              )
              .min(1)
              .optional(),
            is_active: z.boolean().optional(),
          })
          .refine(
            (data) => {
              if (data.phase_count === undefined && data.phases === undefined) {
                return true;
              }

              if (data.phase_count !== undefined && data.phases !== undefined) {
                return data.phases.length === data.phase_count;
              }

              return true;
            },
            {
              message: "phases must match phase_count",
              path: ["phases"],
            },
          );

        const { challenge_type_id } = paramsSchema.parse(req.params);
        const body = bodySchema.parse(req.body);

        const result = await session.withTransaction(async () => {
          const challenge = await challengeService.getChallengeType({
            _id: challenge_type_id,
          });

          if (!challenge) {
            throw new ApplicationError(
              "Challenge type not found",
              httpStatus.NOT_FOUND,
            );
          }

          if (body.name) {
            const existing = await challengeService.getChallengeType({
              name: body.name,
              _id: {
                $ne: challenge_type_id,
              },
            });

            if (existing) {
              throw new ApplicationError(
                "Challenge type already exists",
                httpStatus.CONFLICT,
              );
            }
          }

          await challengeService.updateChallengeType(
            { _id: challenge_type_id },
            body,
            session,
          );

          return challengeService.getChallengeType({
            _id: challenge_type_id,
          });
        });

        return sendSuccess({
          res,
          message: "Challenge type updated successfully",
          data: result,
        });
      } catch (error) {
        return sendError({
          res,
          error,
        });
      } finally {
        await session.endSession();
      }
    },
  );
  getChallengeTypes = useAsyncHandler(async (req: Request, res: Response) => {
    try {
      const query = paginationSchema.parse(req.query);
      const result = await challengeService.getAllChallengeTypes(
        {
          is_active: true,
        },
        query,
      );
      const updatedItems = result.items.map((i) => ({
        ...i.toObject(),
        phase_count: i.phase_count - 1,
      }));
      return sendSuccess({
        res,
        message: "Challenge Types Retrieved",
        data: {
          ...result,
          items: updatedItems,
        },
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });
  getChallengeTypesOverview = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const overview = await ChallengeType.aggregate([
          {
            $match: {
              is_active: true,
            },
          },
          {
            $facet: {
              summary: [
                {
                  $group: {
                    _id: null,
                    total_types: {
                      $sum: 1,
                    },
                    names: {
                      $push: "$name",
                    },
                    average_withdrawal_cycle: {
                      $avg: "$withdrawal_cycle",
                    },
                  },
                },
              ],

              account_sizes: [
                {
                  $unwind: "$price_config",
                },
                {
                  $group: {
                    _id: null,
                    min: {
                      $min: "$price_config.account_size",
                    },
                    max: {
                      $max: "$price_config.account_size",
                    },
                  },
                },
              ],

              fees: [
                {
                  $unwind: "$price_config",
                },
                {
                  $group: {
                    _id: null,
                    min: {
                      $min: "$price_config.fee",
                    },
                    max: {
                      $max: "$price_config.fee",
                    },
                  },
                },
              ],
            },
          },
        ]);

        const result = {
          total_types: overview[0]?.summary[0]?.total_types ?? 0,

          names: overview[0]?.summary[0]?.names ?? [],

          account_size_range: {
            min: overview[0]?.account_sizes[0]?.min ?? 0,
            max: overview[0]?.account_sizes[0]?.max ?? 0,
          },

          fee_range: {
            min: overview[0]?.fees[0]?.min ?? 0,
            max: overview[0]?.fees[0]?.max ?? 0,
          },

          average_withdrawal_cycle:
            Number(
              overview[0]?.summary[0]?.average_withdrawal_cycle?.toFixed(2),
            ) ?? 0,
        };

        return sendSuccess({
          res,
          message: "Challenge Types Overview Retrieved",
          data: result,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
  getChallengeTypesBreakdown = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const { start_date, end_date } = paginationSchema.parse(req.query);

        const result = await challengeService.getChallengeTypesBreakdown({
          start_date: start_date ? startOfDay(new Date(start_date)) : undefined,
          end_date: end_date ? endOfDay(new Date(end_date)) : undefined,
        });

        return sendSuccess({
          res,
          message: "Challenge Types Breakdown Retrieved",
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
  getChallengeType = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const { challenge_type_id } = z
          .object({
            challenge_type_id: objectIdSchema,
          })
          .parse(req.params);
        const result = await challengeService.getChallengeType({
          _id: challenge_type_id,
        });
        if (!result) {
          throw new ApplicationError(
            "Challenge Type not found",
            httpStatus.NOT_FOUND,
          );
        }
        return sendSuccess({
          res,
          message: "Challenge Type Retrieved",
          data: result,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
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
  upgradeAccount = useAsyncHandler(async (req: UserRequest, res: Response) => {
    const session = await mongoose.startSession();

    try {
      const { account_id } = z
        .object({
          account_id: objectIdSchema,
        })
        .parse(req.params);

      const { phase } = z
        .object({
          phase: z.nativeEnum(ChallengePhases),
        })
        .parse(req.body);

      const challengeAccount = await ChallengeAccount.findById(
        account_id,
      ).populate<{
        challenge_type: IChallengeType;
      }>("challenge_type");

      if (!challengeAccount) {
        throw new ApplicationError("Account not found", httpStatus.NOT_FOUND);
      }

      const challengeType = challengeAccount.challenge_type;

      if (!challengeType) {
        throw new ApplicationError(
          "Could not upgrade account",
          httpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      const nextPhase = await challengeService.determineNextChallengePhase({
        account: challengeAccount,
        challengeType,
      });

      if (
        challengeAccount.phase === ChallengePhases.FUNDED ||
        !nextPhase.phase ||
        !nextPhase.number
      ) {
        throw new ApplicationError(
          "Account cannot be upgraded",
          httpStatus.BAD_REQUEST,
        );
      }

      if (nextPhase.phase !== phase) {
        throw new ApplicationError(
          `Invalid next phase. Expected ${humanizeText(nextPhase.phase)}`,
          httpStatus.BAD_REQUEST,
        );
      }
      const challengeStats = await matchtradeService.getTradingTargets(
        challengeAccount.mtr_uuid,
      );
      const config = challengeType.price_config.find(
        (p) => p.account_size === challengeAccount.starting_balance,
      );
      if (!config)
        throw new ApplicationError(
          "Could not upgrade account due to account size mismatch",
          httpStatus.INTERNAL_SERVER_ERROR,
        );
      const challengeUuid = matchtradeService.getChallengeId({
        accountSize: config.account_size,
        challengeGroup: challengeType.group,
      });
      await matchtradeService.updatePropAccount({
        challengeUuid,
        accountUuid: challengeAccount.mtr_uuid,
        phaseStep: nextPhase.number,
        tradingDays: 0,
      });

      await session.withTransaction(async () => {
        await challengeService.recordPhaseHistory(
          challengeAccount._id.toString(),
          {
            phase: challengeAccount.phase,
            target: challengeStats.profitTarget.target,
            achieved: challengeStats.profitTarget.current,
            days_traded: challengeStats.daysTraded,
            status: ChallengeAccountStatus.PASSED,
            completed_at: new Date(),
          },
          session,
        );

        await ChallengeAccount.findByIdAndUpdate(
          challengeAccount._id,
          {
            phase: nextPhase.phase,
            days_traded: 0,
            is_ready_for_evaluation: false,
            balance: challengeAccount.starting_balance,
            equity: challengeAccount.equity,
            ...(nextPhase.phase === ChallengePhases.FUNDED && {
              funded_at: new Date(),
            }),
          },
          {
            session,
          },
        );
        notificationService.recordNotification({
          user: challengeAccount.user._id.toString(),
          type: NotificationType.CHALLENGE,
          title: `Account upgraded to ${humanizeText(String(nextPhase.phase))}`,
          message: `Your trading account has been upgraded to ${humanizeText(String(nextPhase.phase))}`,
          meta: {
            challenge_account_id: challengeAccount._id,
            login: challengeAccount.login,
            challenge_name: challengeAccount.challenge_type.name,
            account_size: challengeAccount.starting_balance,
          },
          broadcast: true,
        });
        await certificateService.createCertificateAsync(
          {
            user: challengeAccount.user._id,
            challenge_account: challengeAccount._id,
            type:
              nextPhase.phase === ChallengePhases.FUNDED
                ? CertificateType.FUNDED
                : CertificateType.PASS_PHASE_1,
            issued_at: new Date(),
          },
          session,
        );
      });

      return sendSuccess({
        res,
        message: "Challenge account upgraded successfully",
        data: nextPhase,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    } finally {
      await session.endSession();
    }
  });
  breachAccount = useAsyncHandler(async (req: UserRequest, res: Response) => {
    const session = await mongoose.startSession();

    try {
      const { account_id } = z
        .object({
          account_id: objectIdSchema,
        })
        .parse(req.params);

      const { breached_reason } = z
        .object({
          breached_reason: z.string().min(1),
        })
        .parse(req.body);

      const challengeAccount = await ChallengeAccount.findById(
        account_id,
      ).populate<{
        challenge_type: IChallengeType;
      }>("challenge_type");

      if (!challengeAccount) {
        throw new ApplicationError("Account not found", httpStatus.NOT_FOUND);
      }
      if (challengeAccount.status === ChallengeAccountStatus.BREACHED)
        throw new ApplicationError(
          "Account already breached.",
          httpStatus.BAD_REQUEST,
        );

      const challengeType = challengeAccount.challenge_type;

      if (!challengeType) {
        throw new ApplicationError(
          "Could not upgrade account",
          httpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      const challengeStats = await matchtradeService.getTradingTargets(
        challengeAccount.mtr_uuid,
      );
      await matchtradeService.updatePropAccountStatus({
        accountUuid: challengeAccount.mtr_uuid,
        status: MatchTradeAccountState.LOCKED,
      });

      const result = await session.withTransaction(async () => {
        await challengeService.recordPhaseHistory(
          challengeAccount._id.toString(),
          {
            phase: challengeAccount.phase,
            target: challengeStats.profitTarget.target,
            achieved: challengeStats.profitTarget.current,
            days_traded: challengeStats.daysTraded,
            status: ChallengeAccountStatus.BREACHED,
            completed_at: new Date(),
          },
          session,
        );

        const challenge = await ChallengeAccount.findByIdAndUpdate(
          challengeAccount._id,
          {
            status: ChallengeAccountStatus.BREACHED,
            breached_at: new Date(),
            breached_reason,
          },
          {
            session,
            returnDocument: "after",
          },
        );
        notificationService.recordNotification({
          user: challengeAccount.user._id.toString(),
          type: NotificationType.CHALLENGE,
          title: `Account breached`,
          message: `Your trading account has been manually breached for violating platform rules`,
          meta: {
            challenge_account_id: challengeAccount._id,
            login: challengeAccount.login,
            challenge_name: challengeAccount.challenge_type.name,
            account_size: challengeAccount.starting_balance,
          },
          broadcast: true,
        });
        return challenge;
      });

      return sendSuccess({
        res,
        message: "Challenge account breached successfully",
        data: result,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    } finally {
      await session.endSession();
    }
  });
  reactivateAccount = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      const session = await mongoose.startSession();

      try {
        const { account_id } = z
          .object({
            account_id: objectIdSchema,
          })
          .parse(req.params);

        const challengeAccount = await ChallengeAccount.findById(account_id);

        if (!challengeAccount) {
          throw new ApplicationError("Account not found", httpStatus.NOT_FOUND);
        }

        if (challengeAccount.status !== ChallengeAccountStatus.BREACHED) {
          throw new ApplicationError(
            "Only breached accounts can be reactivated",
            httpStatus.BAD_REQUEST,
          );
        }

        await matchtradeService.updatePropAccountStatus({
          accountUuid: challengeAccount.mtr_uuid,
          status: MatchTradeAccountState.ACTIVE,
        });

        const challengeStats = await matchtradeService.getTradingTargets(
          challengeAccount.mtr_uuid,
        );

        const result = await session.withTransaction(async () => {
          await challengeService.recordPhaseHistory(
            challengeAccount._id.toString(),
            {
              phase: challengeAccount.phase,
              target: challengeStats.profitTarget.target,
              achieved: challengeStats.profitTarget.current,
              days_traded: challengeStats.daysTraded,
              status: ChallengeAccountStatus.ACTIVE,
              completed_at: new Date(),
            },
            session,
          );

          return await ChallengeAccount.findByIdAndUpdate(
            challengeAccount._id,
            {
              status: ChallengeAccountStatus.ACTIVE,
              breached_at: null,
              breached_reason: null,
              is_ready_for_evaluation: false,
            },
            {
              session,
              returnDocument: "after",
            },
          );
        });

        return sendSuccess({
          res,
          message: "Challenge account reactivated successfully",
          data: result,
        });
      } catch (error) {
        return sendError({
          res,
          error,
        });
      } finally {
        await session.endSession();
      }
    },
  );
  getAllChallengeAccountMetrics = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const { start_date, end_date } = paginationSchema.parse(req.query);

        const matchFilter =
          start_date && end_date
            ? {
                created_at: {
                  $gte: startOfDay(new Date(start_date)),
                  $lte: endOfDay(new Date(end_date)),
                },
              }
            : {};

        const [metrics] = await ChallengeAccount.aggregate([
          {
            $match: matchFilter,
          },
          {
            $facet: {
              total: [
                {
                  $count: "count",
                },
              ],

              active: [
                {
                  $match: {
                    status: ChallengeAccountStatus.ACTIVE,
                  },
                },
                {
                  $count: "count",
                },
              ],

              breached: [
                {
                  $match: {
                    status: ChallengeAccountStatus.BREACHED,
                  },
                },
                {
                  $count: "count",
                },
              ],

              phase_1: [
                {
                  $match: {
                    phase: ChallengePhases.PHASE_1,
                  },
                },
                {
                  $group: {
                    _id: "$status",
                    count: {
                      $sum: 1,
                    },
                  },
                },
              ],

              phase_2: [
                {
                  $match: {
                    phase: ChallengePhases.PHASE_2,
                  },
                },
                {
                  $group: {
                    _id: "$status",
                    count: {
                      $sum: 1,
                    },
                  },
                },
              ],

              funded: [
                {
                  $match: {
                    phase: ChallengePhases.FUNDED,
                  },
                },
                {
                  $group: {
                    _id: "$status",
                    count: {
                      $sum: 1,
                    },
                  },
                },
              ],

              ready_for_evaluation: [
                {
                  $match: {
                    is_ready_for_evaluation: true,
                  },
                },
                {
                  $count: "count",
                },
              ],
            },
          },
        ]);

        const formatStatusMetrics = (
          data: {
            _id: ChallengeAccountStatus;
            count: number;
          }[],
        ) => ({
          active:
            data.find((item) => item._id === ChallengeAccountStatus.ACTIVE)
              ?.count ?? 0,

          breached:
            data.find((item) => item._id === ChallengeAccountStatus.BREACHED)
              ?.count ?? 0,
        });

        return sendSuccess({
          res,
          message: "Metrics Retrieved",
          data: {
            total_accounts: metrics.total[0]?.count ?? 0,

            active_accounts: metrics.active[0]?.count ?? 0,

            breached_accounts: metrics.breached[0]?.count ?? 0,

            phase_1: formatStatusMetrics(metrics.phase_1),

            phase_2: formatStatusMetrics(metrics.phase_2),

            funded: formatStatusMetrics(metrics.funded),

            ready_for_evaluation: metrics.ready_for_evaluation[0]?.count ?? 0,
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

export default new ChallengeController();
