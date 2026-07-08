import { Response } from "express";
import { ENV } from "../../config";
import { sendError, sendSuccess, useAsyncHandler } from "../../handlers";
import { UserRequest } from "../../middlewares";
import cloudinaryService from "../shared/cloudinary/cloudinary.service";
import Media, { MediaLocation } from "./models/media.model";
import { ManagerRequest } from "../manager/manager.guard";

export class MediaController {
  uploadSingleFile = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      try {
        if (!req.file) {
          throw new Error("No file uploaded");
        }

        const upload = await cloudinaryService.uploadFile(req.file.path, {
          folder: `${ENV.CLOUDINARY_BASE_DIRECTORY}/${req.user!._id}/uploads`,
        });

        const media = await Media.create({
          user: req.user!._id,

          original_name: req.file.originalname,
          filename: upload.display_name ?? upload.original_filename,

          mime_type:
            upload.resource_type === "raw"
              ? req.file.mimetype
              : `${upload.resource_type}/${upload.format}`,

          extension: upload.format,
          size: upload.bytes,

          url: upload.secure_url,
          external_key: upload.public_id,

          location: MediaLocation.CLOUDINARY,
          is_public: true,

          metadata: {
            asset_id: upload.asset_id,
            version: upload.version,
            resource_type: upload.resource_type,
            width: upload.width,
            height: upload.height,
            format: upload.format,
          },
        });

        return sendSuccess({
          res,
          message: "File uploaded successfully",
          data: media,
        });
      } catch (error) {
        return sendError({
          res,
          error,
        });
      }
    },
  );
  managerSingleUpload = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        if (!req.file) {
          throw new Error("No file uploaded");
        }

        const upload = await cloudinaryService.uploadFile(req.file.path, {
          folder: `${ENV.CLOUDINARY_BASE_DIRECTORY}/admin/uploads`,
        });

        return sendSuccess({
          res,
          message: "File uploaded successfully",
          data: {
            url: upload.secure_url,
            public_id: upload.public_id,
            resource_type: upload.resource_type,
            format: upload.format,
            width: upload.width,
            height: upload.height,
            size: upload.bytes,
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

export default new MediaController();
