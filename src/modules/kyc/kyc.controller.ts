import { UserRequest } from "../../middlewares";
import {
  ApplicationError,
  PaginatedResult,
  paginationSchema,
  sendError,
  sendSuccess,
  useAsyncHandler,
} from "../../handlers";
import { Response } from "express";
import kycService from "./kyc.service";
import httpStatus from "http-status";
import { IUserKyc, KycStatus, KycType } from "./models";
import z from "zod";
import mediaService from "../media/media.service";
import mongoose, { QueryFilter } from "mongoose";
import { ManagerRequest } from "../manager/manager.guard";
import UserKyc from "./models/kyc.model";
import { objectIdSchema } from "../../helpers";
import notificationService from "../notification/notification.service";
import { NotificationType } from "../notification/models";
import { endOfDay, startOfDay } from "date-fns";

export class KycController {
  getKycState = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      const userId = req.user!._id;

      const kycs = await kycService.getUserKycs(userId.toString());

      const kycMap: Record<KycType, any> = {
        [KycType.GOVERNMENT_ID]: null,
        [KycType.PROOF_OF_ADDRESS]: null,
        [KycType.LIVENESS]: null,
      };

      kycs.forEach((kyc: IUserKyc) => {
        kycMap[kyc.type] = kyc;
      });

      const personal_info_completed = Boolean(
        req.user?.first_name &&
        req.user?.last_name &&
        req.user?.country &&
        req.user?.date_of_birth,
      );

      const is_completed =
        personal_info_completed &&
        kycMap.government_id?.status === KycStatus.APPROVED &&
        kycMap.proof_of_address?.status === KycStatus.APPROVED &&
        kycMap.liveness_check?.status === KycStatus.APPROVED;

      let status: string = "incomplete";
      let description = "Your KYC is incomplete";

      if (is_completed) {
        status = "completed";
        description = "Your KYC is fully verified";
      } else if (
        kycMap.government_id ||
        kycMap.proof_of_address ||
        kycMap.liveness_check
      ) {
        status = "in_progress";
        description = "Your KYC is in progress";
      }

      return sendSuccess({
        res,
        message: "KYC state fetched!",
        data: {
          status,
          description,
          completed: is_completed,

          personal_info: {
            completed: personal_info_completed,
          },

          government_id: kycMap.government_id,
          proof_of_address: kycMap.proof_of_address,
          liveness_check: kycMap.liveness_check,
        },
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });
  submitSingleKyc = useAsyncHandler(async (req: UserRequest, res: Response) => {
    const session = await mongoose.startSession();

    try {
      const userId = req.user!._id;

      const { type, media_id } = z
        .object({
          type: z.nativeEnum(KycType),
          media_id: z.string().min(1),
        })
        .parse(req.body);

      const media = await mediaService.getMedia({
        _id: media_id,
        user: userId,
      });

      if (!media) {
        throw new ApplicationError("Media not found", httpStatus.NOT_FOUND);
      }

      const existingKyc = await kycService.getKyc({
        user: userId,
        type,
      });

      if (existingKyc?.status === KycStatus.APPROVED) {
        throw new ApplicationError(
          `Your ${type} has already been approved`,
          httpStatus.BAD_REQUEST,
        );
      }

      const kyc = await session.withTransaction(async () => {
        if (existingKyc) {
          await kycService.deleteKyc({ user: userId, type }, session);
        }

        return await kycService.createKyc(
          {
            user: userId,
            type,
            media: media._id,
            status: KycStatus.PENDING,
          },
          session,
        );
      });

      return sendSuccess({
        res,
        message: "KYC submitted successfully!",
        data: kyc,
      });
    } catch (error) {
      return sendError({ res, error });
    } finally {
      session.endSession();
    }
  });
  submitBulkKyc = useAsyncHandler(async (req: UserRequest, res: Response) => {
    const session = await mongoose.startSession();

    try {
      const userId = req.user!._id;

      const { items } = z
        .object({
          items: z
            .array(
              z.object({
                type: z.nativeEnum(KycType),
                media_id: z.string().min(1),
              }),
            )
            .min(1, "At least one KYC item is required"),
        })
        .parse(req.body);

      const result = await session.withTransaction(async () => {
        const created: any[] = [];

        for (const item of items) {
          const media = await mediaService.getMedia({
            _id: item.media_id,
            user: userId,
          });

          if (!media) {
            throw new ApplicationError(
              `Media not found for ${item.type}`,
              httpStatus.NOT_FOUND,
            );
          }

          const existing = await kycService.getKyc({
            user: userId,
            type: item.type,
          });

          if (existing?.status === KycStatus.APPROVED) {
            throw new ApplicationError(
              `${item.type} already approved`,
              httpStatus.BAD_REQUEST,
            );
          }

          if (existing) {
            await kycService.deleteKyc(
              { user: userId, type: item.type },
              session,
            );
          }

          const kyc = await kycService.createKyc(
            {
              user: userId,
              type: item.type,
              media: media._id,
              status: KycStatus.PENDING,
            },
            session,
          );

          created.push(kyc);
        }

        return created;
      });

      return sendSuccess({
        res,
        message: "Bulk KYC submitted successfully!",
        data: result,
      });
    } catch (error) {
      return sendError({ res, error });
    } finally {
      session.endSession();
    }
  });
  getMyKycs = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      const query = paginationSchema
        .extend({
          status: z.nativeEnum(KycStatus).optional(),
          type: z.nativeEnum(KycType).optional(),
        })
        .parse(req.query);
      const filters: QueryFilter<IUserKyc> = {
        user: req.user!._id,
      };
      if (query.status) filters.status = query.status;
      if (query.type) filters.type = query.type;
      const result = await kycService.getKycs(filters, query);
      return sendSuccess({
        res,
        message: "KYC records fetched!",
        data: result,
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });
  getMyKyc = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      const params = z.object({
        type: z.nativeEnum(KycType),
      });

      const { type } = params.parse(req.params);

      const kyc = await kycService.getKyc({
        user: req.user!._id,
        type,
      });

      if (!kyc) {
        throw new ApplicationError(
          "KYC record not found",
          httpStatus.NOT_FOUND,
        );
      }

      return sendSuccess({
        res,
        message: "KYC record fetched!",
        data: kyc,
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });

  getKycs = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    try {
      const querySchema = paginationSchema.extend({
        status: z.nativeEnum(KycStatus).optional(),
        type: z.nativeEnum(KycType).optional(),
        user_id: z.string().optional(),
      });

      const {
        status,
        type,
        start_date,
        end_date,
        user_id,
        search,
        page,
        per_page,
      } = querySchema.parse(req.query);

      const filters: Record<string, any> = {};

      if (status) {
        filters.status = status;
      }

      if (user_id) {
        filters.user = new mongoose.Types.ObjectId(user_id);
      }

      if (type) {
        filters.type = type;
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

      const skip = (page - 1) * per_page;

      const basePipeline: any[] = [
        {
          $match: filters,
        },
        {
          $group: {
            _id: "$user",
            kycs: {
              $push: "$$ROOT",
            },
            latest_submission: {
              $max: "$created_at",
            },
          },
        },
        {
          $lookup: {
            from: "users",
            localField: "_id",
            foreignField: "_id",
            as: "user",
          },
        },
        {
          $unwind: "$user",
        },
      ];

      if (search) {
        basePipeline.push({
          $match: {
            $or: [
              {
                "user.email": {
                  $regex: search,
                  $options: "i",
                },
              },
              {
                "user.first_name": {
                  $regex: search,
                  $options: "i",
                },
              },
              {
                "user.last_name": {
                  $regex: search,
                  $options: "i",
                },
              },
            ],
          },
        });
      }

      const countPipeline = [
        ...basePipeline,
        {
          $count: "total",
        },
      ];

      const pipeline = [
        ...basePipeline,

        {
          $unwind: "$kycs",
        },

        {
          $lookup: {
            from: "media",
            localField: "kycs.media",
            foreignField: "_id",
            as: "kycs.media",
          },
        },

        {
          $unwind: {
            path: "$kycs.media",
            preserveNullAndEmptyArrays: true,
          },
        },

        {
          $group: {
            _id: "$_id",
            user: {
              $first: "$user",
            },
            kycs: {
              $push: "$kycs",
            },
            latest_submission: {
              $first: "$latest_submission",
            },
          },
        },

        {
          $sort: {
            latest_submission: -1,
          },
        },

        {
          $skip: skip,
        },

        {
          $limit: per_page,
        },
      ];

      const [items, countResult] = await Promise.all([
        UserKyc.aggregate(pipeline),
        UserKyc.aggregate(countPipeline),
      ]);

      const total = countResult[0]?.total ?? 0;

      const result: PaginatedResult<any> = {
        items,
        total,
        page,
        per_page,
        total_pages: Math.ceil(total / per_page),
        timestamp: new Date(),
      };

      return sendSuccess({
        res,
        message: "KYC records fetched successfully",
        data: result,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  updateKyc = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    try {
      const { kyc_id } = z
        .object({
          kyc_id: objectIdSchema,
        })
        .parse(req.params);

      const { status, note } = z
        .object({
          status: z.nativeEnum(KycStatus),
          note: z.string().trim().optional(),
        })
        .parse(req.body);

      const kyc = await kycService.updateKyc(
        {
          _id: kyc_id,
        },
        {
          status,
          note,
          ...(status === KycStatus.APPROVED && {
            note: note || undefined,
          }),
        },
      );
      notificationService.recordNotification({
        user: kyc.user._id.toString(),
        type: NotificationType.KYC,
        title: `Your KYC status has changed`,
        message: `Your KYC status has been updated to ${status}`,
        meta: kyc,
        broadcast: true,
      });

      return sendSuccess({
        res,
        message: "KYC updated successfully",
        data: kyc,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
}
export default new KycController();
