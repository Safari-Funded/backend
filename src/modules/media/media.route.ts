import { Router } from "express";
import multer from "multer";
import mediaController from "./media.controller";

export const mediaRoutes = Router();
const upload = multer({
  dest: "tmp/",
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
});
mediaRoutes.post(
  "/upload/single",
  upload.single("file"),
  mediaController.uploadSingleFile,
);
