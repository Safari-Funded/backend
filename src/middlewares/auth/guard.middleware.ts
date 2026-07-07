import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import { IUser, UserStatus } from "../../modules/user/models";
import { sendError } from "../../handlers";
import { IUserAuth } from "../../modules/auth/models";
import authService from "../../modules/auth/auth.service";
import User from "../../modules/user/models/user.model";
export interface UserRequest extends Request {
  user?: IUser;
}
export const IS_USER_AUTH =
  () =>
  async (
    req: UserRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const cookies = req.cookies;
    const accessToken = cookies?.access_token;
    const authHeader = req.headers["authorization"];
    const token = accessToken || (authHeader && authHeader.split(" ")[1]);
    if (!token) {
      sendError({
        res,
        error: new Error("No token provided"),
        statusCode: httpStatus.FORBIDDEN,
      });
      return;
    }
    try {
      const userAuth: IUserAuth = await authService.verifyAccessToken(token);
      const user = userAuth.user as IUser;
      if (!user) {
        sendError({
          res,
          error: new Error("User not found"),
          statusCode: httpStatus.NOT_FOUND,
        });
        return;
      }
      if (user.status === UserStatus.BANNED) {
        sendError({
          res,
          error: new Error("Access Denied. Your account has been re"),
          statusCode: httpStatus.FORBIDDEN,
        });
        return;
      }
      await User.findByIdAndUpdate(user._id, {
        last_activity: new Date(),
      });
      req.user = user;
      next();
    } catch (error) {
      sendError({
        res,
        error: new Error("Failed to authenticate token"),
        statusCode: httpStatus.FORBIDDEN,
      });
      return;
    }
  };
