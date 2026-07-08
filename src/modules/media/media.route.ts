import { Router } from "express";
import multer from "multer";
import mediaController from "./media.controller";
import { IS_USER_AUTH } from "../../middlewares";
import { IS_MANAGER_AUTH } from "../manager/manager.guard";

export const mediaRoutes = Router();
const upload = multer({
  dest: "tmp/",
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
});
mediaRoutes.post(
  "/upload/single",
  IS_USER_AUTH(),
  upload.single("file"),
  mediaController.uploadSingleFile,
);
mediaRoutes.post(
  "/manager/upload/single",
  IS_MANAGER_AUTH([]),
  upload.single("file"),
  mediaController.managerSingleUpload,
);
