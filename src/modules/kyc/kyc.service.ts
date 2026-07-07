import { ClientSession, QueryFilter, UpdateQuery } from "mongoose";
import { IUserKyc } from "./models";
import UserKyc, { KycStatus, KycType } from "./models/kyc.model";
import {
  ApplicationError,
  PaginatedResult,
  PaginationOptions,
  usePaginate,
} from "../../handlers";
import httpStatus from "http-status";
import { populate } from "dotenv";

export class KycService {
  async createKyc(
    payload: Partial<IUserKyc>,
    session?: ClientSession,
  ): Promise<IUserKyc> {
    try {
      const [kyc] = await UserKyc.create([payload], { session });

      return kyc;
    } catch (error: any) {
      throw new Error(error?.message || "Failed to create KYC record.");
    }
  }
  async getKyc(filter: QueryFilter<IUserKyc>): Promise<IUserKyc | null> {
    return UserKyc.findOne(filter);
  }

  async getKycs(
    filters: QueryFilter<IUserKyc>,
    options: PaginationOptions,
  ): Promise<PaginatedResult<IUserKyc>> {
    try {
      return await usePaginate<IUserKyc>({
        model: UserKyc,
        filters,
        options: {
          ...options,
          populate: [
            {
              path: "media",
              select: "-user -metadata -is_public",
            },
          ],
        },
      });
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;
      throw new Error(error?.message || "An unexpected error occurred.");
    }
  }

  async getUserKycs(userId: string): Promise<IUserKyc[]> {
    return UserKyc.find({ user: userId })
      .sort({
        created_at: -1,
      })
      .populate([
        {
          path: "media",
          select: "-user -metadata -is_public",
        },
      ]);
  }
  async upsertKyc(
    userId: string,
    type: KycType,
    documentUrl: string,
    session?: ClientSession,
  ): Promise<IUserKyc> {
    const kyc = await UserKyc.findOneAndUpdate(
      {
        user: userId,
        type,
      },
      {
        documentUrl,
        status: KycStatus.PENDING,
        note: undefined,
      },
      {
        upsert: true,
        returnDocument: "after",
        session,
      },
    );

    return kyc;
  }
  async updateKyc(
    filter: QueryFilter<IUserKyc>,
    update: UpdateQuery<IUserKyc>,
    session?: ClientSession,
  ): Promise<IUserKyc> {
    try {
      const kyc = await UserKyc.findOneAndUpdate(filter, update, {
        returnDocument: "after",
        session,
      });

      if (!kyc) {
        throw new ApplicationError(
          "KYC record not found",
          httpStatus.NOT_FOUND,
        );
      }

      return kyc;
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;
      throw new Error(error?.message || "An unexpected error occurred.");
    }
  }

  async deleteKyc(
    filter: QueryFilter<IUserKyc>,
    session?: ClientSession,
  ): Promise<void> {
    try {
      const deletedKyc = await UserKyc.findOneAndDelete(filter, {
        session,
      });

      if (!deletedKyc) {
        throw new ApplicationError(
          "KYC record not found",
          httpStatus.NOT_FOUND,
        );
      }
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;
      throw new Error(error?.message || "An unexpected error occurred.");
    }
  }
  async isKycCompleted(userId: string): Promise<boolean> {
    const kycs = await UserKyc.find({
      user: userId,
    }).select("type status");

    const requiredKycTypes = [
      KycType.GOVERNMENT_ID,
      KycType.PROOF_OF_ADDRESS,
      KycType.LIVENESS,
    ];

    const kycStatusMap = new Map<KycType, KycStatus>();

    kycs.forEach((kyc) => {
      kycStatusMap.set(kyc.type, kyc.status);
    });

    return requiredKycTypes.every(
      (type) => kycStatusMap.get(type) === KycStatus.APPROVED,
    );
  }
}
export default new KycService();
