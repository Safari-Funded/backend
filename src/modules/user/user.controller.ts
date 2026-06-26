import httpStatus from "http-status";
import { ApplicationError, sendSuccess, useAsyncHandler } from "../../handlers";
import userService from "./user.service";
import { Response } from "express";
import { UserRequest } from "../../middlewares/auth/guard.middleware";
import metaService from "../meta/meta.service";

export class UserController {
  getProfile = useAsyncHandler(async (req: UserRequest, res: Response) => {
    const user = await userService.getUser({
      _id: req.user?._id,
    });

    if (!user) {
      throw new ApplicationError("User not found", httpStatus.NOT_FOUND);
    }

    const country = user.country
      ? await metaService.getSingleCountry(String(user.country))
      : user.country;

    return sendSuccess({
      res,
      message: "Profile fetched!",
      data: {
        ...user.toObject(),
        country,
      },
    });
  });
}

export default new UserController();
