import { Router } from "express";
import multer from "multer";

import { IS_MANAGER_AUTH } from "../manager/manager.guard";
import bannerController from "./banner.controller";

export const bannerRoutes = Router();

const upload = multer({
  dest: "tmp/",
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
  fileFilter: (_req, file, callback) => {
    if (!file.mimetype.startsWith("image/")) {
      return callback(new Error("Only image files are allowed"));
    }

    callback(null, true);
  },
});

bannerRoutes.post(
  "/",
  IS_MANAGER_AUTH(["settings.manage"]),
  upload.single("file"),
  bannerController.createBanner,
);

bannerRoutes.get(
  "/",
  IS_MANAGER_AUTH(["settings.view"]),
  bannerController.getBanners,
);
bannerRoutes.get("/public", bannerController.getPublicBanners);

bannerRoutes.get(
  "/:banner_id",
  IS_MANAGER_AUTH(["settings.view"]),
  bannerController.getBanner,
);

bannerRoutes.patch(
  "/reorder",
  IS_MANAGER_AUTH(["settings.update"]),
  bannerController.reorderBanners,
);

bannerRoutes.delete(
  "/:banner_id",
  IS_MANAGER_AUTH(["settings.manage"]),
  bannerController.deleteBanner,
);

bannerRoutes.patch(
  "/:banner_id",
  IS_MANAGER_AUTH(["settings.update"]),
  upload.single("file"),
  bannerController.updateBanner,
);
