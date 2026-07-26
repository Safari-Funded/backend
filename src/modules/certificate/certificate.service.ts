import { ClientSession, QueryFilter, UpdateQuery } from "mongoose";
import { ICertificate } from "./models";
import Certificate from "./models/certificate.model";
import {
  ApplicationError,
  PaginatedResult,
  PaginationOptions,
  usePaginate,
} from "../../handlers";
import httpStatus from "http-status";
import { ICreateCertificatePayload } from "./models/types";

export class CertificateService {
  async createCertificate(
    payload: Partial<ICertificate>,
    session?: ClientSession,
  ): Promise<ICertificate> {
    try {
      const [certificate] = await Certificate.create([payload], {
        session,
      });
      return certificate;
    } catch (error: any) {
      throw new Error(error?.message || "Failed to create certificate.");
    }
  }
  async createCertificateAsync(
    payload: ICreateCertificatePayload,
    session?: ClientSession,
  ): Promise<void> {
    try {
      await this.createCertificate(
        {
          ...payload,
          issued_at: payload.issued_at ?? new Date(),
        } as Partial<ICertificate>,
        session,
      );
    } catch (error) {
      console.error("Failed to create certificate:", error);
    }
  }

  async getCertificate(
    filter: QueryFilter<ICertificate>,
  ): Promise<ICertificate | null> {
    return Certificate.findOne(filter);
  }

  async updateCertificate(
    filter: QueryFilter<ICertificate>,
    update: UpdateQuery<ICertificate>,
    session?: ClientSession,
  ): Promise<ICertificate> {
    try {
      const certificate = await Certificate.findOneAndUpdate(filter, update, {
        returnDocument: "after",
        session,
      });

      if (!certificate) {
        throw new ApplicationError(
          "Certificate not found",
          httpStatus.NOT_FOUND,
        );
      }

      return certificate;
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;

      throw new Error(error?.message || "Failed to update certificate.");
    }
  }

  async getCertificates(
    filters: QueryFilter<ICertificate>,
    options: PaginationOptions,
  ): Promise<PaginatedResult<ICertificate>> {
    try {
      return await usePaginate<ICertificate>({
        model: Certificate,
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
            {
              path: "payout",
            },
          ],
        },
      });
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;

      throw new Error(error?.message || "An unexpected error occurred.");
    }
  }

  async deleteCertificate(
    filter: QueryFilter<ICertificate>,
    session?: ClientSession,
  ): Promise<void> {
    try {
      const result = await Certificate.deleteOne(filter, {
        session,
      });

      if (result.deletedCount === 0) {
        throw new ApplicationError(
          "Certificate not found",
          httpStatus.NOT_FOUND,
        );
      }
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;

      throw new Error(error?.message || "Failed to delete certificate.");
    }
  }
}

export default new CertificateService();
