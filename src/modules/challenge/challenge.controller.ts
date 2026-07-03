import { Request, Response } from "express";
import mongoose from "mongoose";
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
import { IChallengeType } from "./models";
import { ChallengeGroup, ChallengePhases } from "./types";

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
}

export default new ChallengeController();
