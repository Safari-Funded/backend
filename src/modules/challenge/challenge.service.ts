import { ClientSession, QueryFilter, UpdateQuery } from "mongoose";
import {
  ChallengeAccountStatus,
  IChallengeAccount,
  IChallengeType,
} from "./models";
import ChallengeType from "./models/challenge-types.model";
import {
  PaginatedResult,
  PaginationOptions,
  usePaginate,
  ApplicationError,
} from "../../handlers";
import ChallengeAccount from "./models/challenge-account.model";
import httpStatus from "http-status";
import { ChallengePhases } from "./types";
import { endOfDay, startOfDay } from "date-fns";

export class ChallengeService {
  async createChallengeType(
    payload: Partial<IChallengeType>,
    session?: ClientSession,
  ): Promise<IChallengeType> {
    try {
      const created = await ChallengeType.create([payload], { session });
      return created[0];
    } catch (error: any) {
      throw new Error(error?.message || "Failed to create challenge type");
    }
  }
  async updateChallengeType(
    filter: QueryFilter<IChallengeType>,
    update: UpdateQuery<IChallengeType>,
    session?: ClientSession,
  ): Promise<IChallengeType> {
    try {
      const updated = await ChallengeType.findOneAndUpdate(filter, update, {
        returnDocument: "after",
        session,
      });

      if (!updated) {
        throw new ApplicationError("Payout not found", httpStatus.NOT_FOUND);
      }

      return updated;
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;

      throw new Error(error?.message || "Failed to update.");
    }
  }
  async getAllChallengeTypes(
    filters: QueryFilter<IChallengeType>,
    options: PaginationOptions,
  ): Promise<PaginatedResult<IChallengeType>> {
    try {
      return await usePaginate<IChallengeType>({
        model: ChallengeType,
        filters,
        options: {
          ...options,
        },
      });
    } catch (error: any) {
      if (error instanceof ApplicationError) {
        throw error;
      }
      throw new Error(error?.message || "An unexpected error occurred.");
    }
  }
  async getChallengeTypesBreakdown(params?: {
    start_date?: Date;
    end_date?: Date;
  }) {
    try {
      const accountMatch: Record<string, any> = {};

      if (params?.start_date || params?.end_date) {
        accountMatch.created_at = {};

        if (params.start_date) {
          accountMatch.created_at.$gte = startOfDay(params.start_date);
        }

        if (params.end_date) {
          accountMatch.created_at.$lte = endOfDay(params.end_date);
        }
      }

      return await ChallengeType.aggregate([
        {
          $lookup: {
            from: "challengeaccounts",
            let: {
              challengeTypeId: "$_id",
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $eq: ["$challenge_type", "$$challengeTypeId"],
                  },
                },
              },
              ...(Object.keys(accountMatch).length
                ? [
                    {
                      $match: accountMatch,
                    },
                  ]
                : []),
            ],
            as: "accounts",
          },
        },
        {
          $project: {
            _id: 1,
            name: 1,
            description: 1,

            total_accounts: {
              $size: "$accounts",
            },

            account_sizes: {
              $map: {
                input: {
                  $setUnion: "$accounts.starting_balance",
                },
                as: "size",
                in: {
                  account_size: "$$size",
                  count: {
                    $size: {
                      $filter: {
                        input: "$accounts",
                        as: "account",
                        cond: {
                          $eq: ["$$account.starting_balance", "$$size"],
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        {
          $sort: {
            total_accounts: -1,
          },
        },
      ]);
    } catch (error: any) {
      throw new Error(
        error?.message || "Failed to get challenge types breakdown",
      );
    }
  }
  async getChallengeType(
    filter: QueryFilter<IChallengeType>,
  ): Promise<IChallengeType | null> {
    return await ChallengeType.findOne(filter);
  }
  async getAllChallengeAccounts(
    filters: QueryFilter<IChallengeAccount>,
    options: PaginationOptions,
  ): Promise<PaginatedResult<IChallengeAccount>> {
    try {
      return await usePaginate<IChallengeAccount>({
        model: ChallengeAccount,
        filters,
        options: {
          ...options,
          populate: [
            {
              path: "challenge_type",
              select: "-phases -price_config",
            },
            {
              path: "user",
            },
          ],
        },
      });
    } catch (error: any) {
      if (error instanceof ApplicationError) {
        throw error;
      }
      throw new Error(error?.message || "An unexpected error occurred.");
    }
  }
  async getChallengeAccount(
    filter: QueryFilter<IChallengeAccount>,
  ): Promise<IChallengeAccount | null> {
    return await ChallengeAccount.findOne(filter).populate([
      {
        path: "challenge_type",
        select: "-phases -price_config",
      },
    ]);
  }
  async determineNextChallengePhase({
    account,
    challengeType,
  }: {
    account: IChallengeAccount;
    challengeType: IChallengeType;
  }): Promise<{
    phase: ChallengePhases | null;
    number: number | null;
  }> {
    const currentIndex = challengeType.phases.findIndex(
      ({ phase }) => phase === account.phase,
    );

    if (currentIndex === -1) {
      throw new ApplicationError(
        "Current challenge phase is invalid",
        httpStatus.BAD_REQUEST,
      );
    }

    const nextPhase = challengeType.phases[currentIndex + 1];

    if (!nextPhase) {
      return {
        phase: null,
        number: null,
      };
    }

    return {
      phase: nextPhase.phase,
      number: currentIndex + 2,
    };
  }
  async recordPhaseHistory(
    challengeAccountId: string,
    payload: {
      phase: ChallengePhases;
      target: number;
      achieved: number;
      days_traded: number;
      status: ChallengeAccountStatus;
      completed_at?: Date;
    },
    session?: ClientSession,
  ): Promise<IChallengeAccount> {
    try {
      const challengeAccount = await ChallengeAccount.findByIdAndUpdate(
        challengeAccountId,
        {
          $push: {
            phase_history: {
              phase: payload.phase,
              target: payload.target,
              achieved: payload.achieved,
              days_traded: payload.days_traded,
              status: payload.status,
              completed_at: payload.completed_at ?? new Date(),
            },
          },
        },
        {
          returnDocument: "after",
          session,
        },
      );

      if (!challengeAccount) {
        throw new ApplicationError(
          "Challenge account not found",
          httpStatus.NOT_FOUND,
        );
      }

      return challengeAccount;
    } catch (error: any) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new Error(
        error?.message || "Failed to record challenge phase history",
      );
    }
  }
}
export default new ChallengeService();
