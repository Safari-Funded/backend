import { v2 as cloudinary } from "cloudinary";
import { ENV } from "../../../config";

cloudinary.config({
  cloud_name: ENV.CLOUDINARY_CLOUDNAME,
  api_key: ENV.CLOUDINARY_API_KEY,
  api_secret: ENV.CLOUDINARY_API_SECRET,
  secure: true,
});

export default cloudinary;
