import { ClientSession, QueryFilter } from "mongoose";
import { IChallengeAccount, IChallengeType } from "./models";
import ChallengeType from "./models/challenge-types.model";
import {
  PaginatedResult,
  PaginationOptions,
  usePaginate,
  ApplicationError,
} from "../../handlers";
import ChallengeAccount from "./models/challenge-account.model";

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
}
export default new ChallengeService();
