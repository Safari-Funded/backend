import { Request, Response } from "express";
import mongoose from "mongoose";
import z from "zod";
import httpStatus from "http-status";

import {
  sendError,
  sendSuccess,
  useAsyncHandler,
  ApplicationError,
  paginationSchema,
} from "../../handlers";
import { ManagerRequest } from "../manager/manager.guard";
import cloudinaryService from "../shared/cloudinary/cloudinary.service";
import bannerService from "./banner.service";
import { objectIdSchema } from "../../helpers";
import Banner from "./models/banner.model";

export class BannerController {
  createBanner = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    const session = await mongoose.startSession();

    try {
      const body = z
        .object({
          title: z.string().min(1),
          target_url: z.string().url().optional(),
          display_order: z.coerce.number().int().min(0).optional(),
          is_active: z.coerce.boolean().optional(),
        })
        .parse(req.body);

      if (!req.file) {
        throw new ApplicationError(
          "Banner image is required",
          httpStatus.BAD_REQUEST,
        );
      }

      const upload = await cloudinaryService.uploadFile(req.file.path, {
        folder: "admin/banners",
      });

      const result = await session.withTransaction(async () => {
        return bannerService.createBanner(
          {
            created_by: req.manager!._id,
            title: body.title,
            image_url: upload.secure_url,
            target_url: body.target_url,
            display_order: body.display_order ?? 0,
            is_active: body.is_active ?? true,
          },
          session,
        );
      });

      return sendSuccess({
        res,
        message: "Banner created successfully",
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

  getBanners = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    try {
      const query = paginationSchema.parse(req.query);

      const result = await bannerService.getAllBanners({}, query);

      return sendSuccess({
        res,
        message: "Banners retrieved successfully",
        data: result,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  getPublicBanners = useAsyncHandler(async (req: Request, res: Response) => {
    try {
      const result = await Banner.find({
        is_active: true,
      }).select("-created_by -is_active");

      return sendSuccess({
        res,
        message: "Banners retrieved successfully",
        data: result,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });

  getBanner = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    try {
      const { banner_id } = z
        .object({
          banner_id: objectIdSchema,
        })
        .parse(req.params);

      const banner = await bannerService.getBanner({
        _id: banner_id,
      });

      if (!banner) {
        throw new ApplicationError("Banner not found", httpStatus.NOT_FOUND);
      }

      return sendSuccess({
        res,
        message: "Banner retrieved successfully",
        data: banner,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });

  updateBanner = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    const session = await mongoose.startSession();

    try {
      const { banner_id } = z
        .object({
          banner_id: objectIdSchema,
        })
        .parse(req.params);

      const body = z
        .object({
          title: z.string().min(1).optional(),
          target_url: z.string().url().optional(),
          display_order: z.coerce.number().int().min(0).optional(),
          is_active: z.coerce.boolean().optional(),
        })
        .parse(req.body);

      const result = await session.withTransaction(async () => {
        const banner = await bannerService.getBanner({
          _id: banner_id,
        });

        if (!banner) {
          throw new ApplicationError("Banner not found", httpStatus.NOT_FOUND);
        }

        if (
          body.display_order !== undefined &&
          body.display_order !== banner.display_order
        ) {
          await bannerService.reorderBanners(
            [
              {
                id: banner._id.toString(),
                display_order: body.display_order,
              },
            ],
            session,
          );
        }

        return bannerService.updateBanner(
          {
            _id: banner_id,
          },
          {
            ...body,
          },
          session,
        );
      });

      return sendSuccess({
        res,
        message: "Banner updated successfully",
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

  deleteBanner = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    const session = await mongoose.startSession();

    try {
      const { banner_id } = z
        .object({
          banner_id: objectIdSchema,
        })
        .parse(req.params);

      const result = await session.withTransaction(async () => {
        return bannerService.deleteBanner(
          {
            _id: banner_id,
          },
          session,
        );
      });

      return sendSuccess({
        res,
        message: "Banner deleted successfully",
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

  reorderBanners = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      const session = await mongoose.startSession();

      try {
        const { banners } = z
          .object({
            banners: z
              .array(
                z.object({
                  id: objectIdSchema,
                  display_order: z.number().int().min(0),
                }),
              )
              .min(1),
          })
          .parse(req.body);

        await session.withTransaction(async () => {
          await bannerService.reorderBanners(banners, session);
        });

        return sendSuccess({
          res,
          message: "Banners reordered successfully",
          data: null,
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
}

export default new BannerController();
