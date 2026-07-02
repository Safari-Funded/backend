import { UploadApiResponse } from "cloudinary";
import { ENV } from "../../../config";
import cloudinary from "./cloudinary.config";
import fs from "fs";

export type UploadResourceType = "image" | "video" | "raw" | "auto";

export interface UploadOptions {
  folder?: string;
  resourceType?: UploadResourceType;
  publicId?: string;
  overwrite?: boolean;
  useFilename?: boolean;
}

export class CloudinaryService {
  uploadFile = async (
    filePath: string,
    options?: UploadOptions,
  ): Promise<UploadApiResponse> => {
    try {
      const result = await cloudinary.uploader.upload(filePath, {
        folder: options?.folder || ENV.CLOUDINARY_BASE_DIRECTORY || "uploads",
        resource_type: options?.resourceType || "auto",
        public_id: options?.publicId,
        overwrite: options?.overwrite ?? false,
        use_filename: options?.useFilename ?? true,
      });

      return result;
    } catch (error) {
      throw new Error(`Cloudinary upload failed: ${error}`);
    } finally {
      if (filePath && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
  };

  uploadMultiple = async (
    files: string[],
    options?: UploadOptions,
  ): Promise<any[]> => {
    const uploads = files.map((file) => this.uploadFile(file, options));
    return Promise.all(uploads);
  };
  deleteFile = async (
    publicId: string,
    resourceType: UploadResourceType = "image",
  ) => {
    return cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
    });
  };

  getOptimizedUrl = (publicId: string, transformations?: any) => {
    return cloudinary.url(publicId, {
      fetch_format: "auto",
      quality: "auto",
      ...transformations,
    });
  };
}

export default new CloudinaryService();
