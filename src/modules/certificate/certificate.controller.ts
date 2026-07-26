import { Response } from "express";
import z from "zod";
import httpStatus from "http-status";

import { UserRequest } from "../../middlewares";
import {
  ApplicationError,
  paginationSchema,
  sendError,
  sendSuccess,
  useAsyncHandler,
} from "../../handlers";

import Certificate, {
  CertificateType,
  ICertificate,
} from "./models/certificate.model";
import certificateService from "./certificate.service";
import User from "../user/models/user.model";
import challengeService from "../challenge/challenge.service";
import { ManagerRequest } from "../manager/manager.guard";
import { objectIdSchema } from "../../helpers";
import mongoose, { QueryFilter } from "mongoose";
import { endOfDay, startOfDay } from "date-fns";

class CertificateController {
  getCertificate = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      const { certificateId } = z
        .object({
          certificateId: z
            .string()
            .regex(/^[0-9a-fA-F]{24}$/, "Invalid certificate ID"),
        })
        .parse(req.params);

      const certificate = await certificateService.getCertificate({
        _id: certificateId,
        user: req.user!._id,
      });

      if (!certificate) {
        throw new ApplicationError(
          "Certificate not found",
          httpStatus.NOT_FOUND,
        );
      }

      await certificate.populate([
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
      ]);

      return sendSuccess({
        res,
        message: "Certificate fetched successfully",
        data: certificate,
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });

  getAllCertificates = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      try {
        const query = paginationSchema
          .extend({
            type: z.nativeEnum(CertificateType).optional(),
          })
          .parse(req.query);

        const filters: any = {
          user: req.user!._id,
        };

        if (query.type) {
          filters.type = query.type;
        }

        const certificates = await certificateService.getCertificates(filters, {
          page: query.page,
          per_page: query.per_page,
        });

        return sendSuccess({
          res,
          message: "Certificates fetched successfully",
          data: certificates,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );

  updateCertificate = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const { certificateId } = z
          .object({
            certificateId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          })
          .parse(req.params);

        const payload = z
          .object({
            type: z.nativeEnum(CertificateType).optional(),
            user: z
              .string()
              .regex(/^[0-9a-fA-F]{24}$/)
              .optional(),
            challenge_account: z
              .string()
              .regex(/^[0-9a-fA-F]{24}$/)
              .optional(),
          })
          .parse(req.body);

        const certificate = await certificateService.getCertificate({
          _id: certificateId,
        });

        if (!certificate) {
          throw new ApplicationError(
            "Certificate not found",
            httpStatus.NOT_FOUND,
          );
        }

        if (payload.user) {
          const user = await User.findById(payload.user);

          if (!user) {
            throw new ApplicationError("User not found", httpStatus.NOT_FOUND);
          }
        }

        if (payload.challenge_account) {
          const account = await challengeService.getChallengeAccount({
            _id: payload.challenge_account,
          });

          if (!account) {
            throw new ApplicationError(
              "Challenge account not found",
              httpStatus.NOT_FOUND,
            );
          }

          const userId = payload.user || certificate.user;

          if (String(account.user) !== String(userId)) {
            throw new ApplicationError(
              "Challenge account does not belong to this user",
              httpStatus.FORBIDDEN,
            );
          }

          if (payload.type && payload.type !== CertificateType.PAYOUT) {
            const duplicate = await certificateService.getCertificate({
              _id: { $ne: certificateId },
              challenge_account: account._id,
              type: payload.type,
            });

            if (duplicate) {
              throw new ApplicationError(
                "Certificate of this type already exists for this challenge account",
                httpStatus.CONFLICT,
              );
            }
          }
        }

        const updated = await certificateService.updateCertificate(
          { _id: certificateId },
          payload,
        );

        await updated.populate([
          {
            path: "user",
          },
          {
            path: "challenge_account",
          },
          {
            path: "payout",
          },
        ]);

        return sendSuccess({
          res,
          message: "Certificate updated successfully",
          data: updated,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );

  deleteCertificate = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const { certificateId } = z
          .object({
            certificateId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          })
          .parse(req.params);

        await certificateService.deleteCertificate({
          _id: certificateId,
        });

        return sendSuccess({
          res,
          message: "Certificate deleted successfully",
          data: null,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );

  getManagerCertificates = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const querySchema = paginationSchema.extend({
          type: z.nativeEnum(CertificateType).optional(),
          challenge_account: objectIdSchema.optional(),
        });

        const {
          user_id,
          type,
          challenge_account,
          search,
          start_date,
          end_date,
          ...options
        } = querySchema.parse(req.query);

        const filters: QueryFilter<ICertificate> = {};

        if (user_id) {
          filters.user = user_id;
        }

        if (type) {
          filters.type = type;
        }

        if (challenge_account) {
          filters.challenge_account = challenge_account;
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

          if (users.length) {
            searchFilters.push({
              user: {
                $in: users.map((u) => u._id),
              },
            });
          }

          if (searchFilters.length) {
            filters.$or = searchFilters;
          }
        }

        const result = await certificateService.getCertificates(
          filters,
          options,
        );

        return sendSuccess({
          res,
          message: "Certificates fetched successfully",
          data: result,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
  getSingleCertificate = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const { certifcateId } = z
          .object({
            certifcateId: objectIdSchema,
          })
          .parse(req.params);

        const certificate = await certificateService.getCertificate({
          _id: certifcateId,
        });

        if (!certificate) {
          throw new ApplicationError(
            "Certificate not found",
            httpStatus.NOT_FOUND,
          );
        }

        await certificate.populate([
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
        ]);

        return sendSuccess({
          res,
          message: "Certificate fetched successfully",
          data: certificate,
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
  getCertificateMetrics = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const { start_date, end_date } = paginationSchema.parse(req.query);

        const match: any = {};

        if (start_date || end_date) {
          match.created_at = {};

          if (start_date) {
            match.created_at.$gte = startOfDay(new Date(start_date));
          }

          if (end_date) {
            match.created_at.$lte = endOfDay(new Date(end_date));
          }
        }

        const [metrics] = await Certificate.aggregate([
          {
            $match: match,
          },
          {
            $facet: {
              total: [
                {
                  $count: "count",
                },
              ],

              phase_1: [
                {
                  $match: {
                    type: CertificateType.PASS_PHASE_1,
                  },
                },
                {
                  $count: "count",
                },
              ],

              funded: [
                {
                  $match: {
                    type: CertificateType.FUNDED,
                  },
                },
                {
                  $count: "count",
                },
              ],

              payout: [
                {
                  $match: {
                    type: CertificateType.PAYOUT,
                  },
                },
                {
                  $count: "count",
                },
              ],

              users: [
                {
                  $group: {
                    _id: "$user",
                  },
                },
                {
                  $count: "count",
                },
              ],

              challenge_accounts: [
                {
                  $group: {
                    _id: "$challenge_account",
                  },
                },
                {
                  $count: "count",
                },
              ],
            },
          },
        ]);

        return sendSuccess({
          res,
          message: "Certificate metrics fetched successfully",
          data: {
            total_certificates: metrics.total[0]?.count ?? 0,
            pass_phase_1: metrics.phase_1[0]?.count ?? 0,
            funded: metrics.funded[0]?.count ?? 0,
            payout: metrics.payout[0]?.count ?? 0,
            unique_users: metrics.users[0]?.count ?? 0,
            unique_challenge_accounts:
              metrics.challenge_accounts[0]?.count ?? 0,
          },
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
}

export default new CertificateController();
