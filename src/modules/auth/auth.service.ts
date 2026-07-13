import UserAuth, { IUserAuth } from "./models/user-auth.model";
import { ClientSession, QueryFilter, UpdateQuery } from "mongoose";
import { IUser, UserStatus } from "../user/models";
import OTP, { OtpPurpose } from "./models/otp.model";
import userService from "../user/user.service";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { ApplicationError } from "../../handlers";
import httpStatus from "http-status";
import { comparePassword, generateNumericCode } from "../../helpers";
import { ENV, IS_PROD } from "../../config";
import { Response } from "express";
import { MAX_ACCESS_TOKEN_TIME, MAX_ACCESS_TOKEN_TIME_MS } from "./constants";
export class AuthService {
  async createUserAuth({
    user,
    password,
    session,
  }: {
    user: IUser;
    password: string;
    session?: ClientSession;
  }) {
    try {
      const userAuth = await UserAuth.create(
        [
          {
            user: user._id,
            password,
          },
        ],
        { session },
      );
      return userAuth[0];
    } catch (err: any) {
      throw new ApplicationError(
        err?.message || "An Unexpected Error Occurred",
        httpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
  async getUserAuth(filter: QueryFilter<IUserAuth>): Promise<IUserAuth | null> {
    const userAuth = await UserAuth.findOne(filter).populate("user");
    return userAuth;
  }
  async generateOtp({ user, purpose }: { user: IUser; purpose: OtpPurpose }) {
    try {
      const code = generateNumericCode(6);
      await OTP.findOneAndUpdate(
        {
          user,
        },
        {
          code,
          purpose,
        },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
      );
      return code;
    } catch (error: any) {
      if (error instanceof ApplicationError) {
        throw error;
      }
      throw new Error(error.message || "An unexpected error occurred.");
    }
  }
  async updateUserAuth(
    filter: QueryFilter<IUserAuth>,
    update: UpdateQuery<IUserAuth>,
    session?: ClientSession,
  ): Promise<IUserAuth> {
    try {
      const updatedUserAuth = await UserAuth.findOneAndUpdate(filter, update, {
        returnDocument: "after",
        session,
      });
      if (!updatedUserAuth) {
        throw new ApplicationError(
          "User auth not found for update",
          httpStatus.NOT_FOUND,
        );
      }
      return updatedUserAuth;
    } catch (error: any) {
      if (error instanceof ApplicationError) {
        throw error;
      }
      throw new Error(error.message || "An unexpected error occurred.");
    }
  }
  async verifyOtp({
    email,
    code,
    purpose,
  }: {
    email: string;
    code: string;
    purpose: OtpPurpose;
  }): Promise<IUser> {
    try {
      const user = await userService.getUser({ email });

      if (!user) {
        throw new ApplicationError("User not found", httpStatus.NOT_FOUND);
      }

      const otpRecord = await OTP.findOne({
        user,
        purpose,
      });

      if (!otpRecord) {
        throw new ApplicationError(
          "Invalid Verification Code",
          httpStatus.BAD_REQUEST,
        );
      }

      if (otpRecord.code !== parseInt(code, 10)) {
        throw new ApplicationError(
          "Incorrect Verification Code",
          httpStatus.BAD_REQUEST,
        );
      }
      if (user.status !== UserStatus.VERIFIED) {
        await userService.updateUser(
          { _id: user._id },
          { status: UserStatus.VERIFIED, is_email_verified: true },
        );
      }

      await OTP.deleteOne({ user });

      return user;
    } catch (error: any) {
      if (error instanceof ApplicationError) {
        throw error;
      }
      throw new Error(error.message || "An unexpected error occurred.");
    }
  }
  hashToken = (token: string) => {
    return crypto.createHash("sha256").update(token).digest("hex");
  };
  async generateAuthTokens({
    userId,
    res,
    session,
  }: {
    userId: string;
    res: Response;
    session?: ClientSession;
  }) {
    const ACCESS_TOKEN_EXPIRY_MS = MAX_ACCESS_TOKEN_TIME_MS;
    const REFRESH_TOKEN_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;
    const payload = {
      sub: userId,
      type: "user",
    };
    const accessToken = jwt.sign(payload, ENV.JWT_ACCESS_SECRET, {
      expiresIn: MAX_ACCESS_TOKEN_TIME,
    });

    const refreshToken = jwt.sign(payload, ENV.JWT_REFRESH_SECRET, {
      expiresIn: "7d",
    });

    const accessTokenHash = this.hashToken(accessToken);
    const refreshTokenHash = this.hashToken(refreshToken);

    const now = Date.now();

    const accessTokenExpiresAt = new Date(now + ACCESS_TOKEN_EXPIRY_MS);
    const refreshTokenExpiresAt = new Date(now + REFRESH_TOKEN_EXPIRY_MS);

    await UserAuth.findOneAndUpdate(
      { user: userId },
      {
        access_token_hash: accessTokenHash,
        refresh_token_hash: refreshTokenHash,
        access_token_expires: accessTokenExpiresAt,
        refresh_token_expires: refreshTokenExpiresAt,
      },
      {
        upsert: true,
        session,
      },
    );

    const cookieOptions = {
      httpOnly: true,
      // secure: IS_PROD,
      secure: true,
      sameSite: "none" as const,
    };

    res.cookie("access_token", accessToken, {
      ...cookieOptions,
      path: "/",
      maxAge: ACCESS_TOKEN_EXPIRY_MS,
    });

    res.cookie("refresh_token", refreshToken, {
      ...cookieOptions,
      path: "/",
      maxAge: REFRESH_TOKEN_EXPIRY_MS,
    });

    return {
      authenticated: true,
      user_id: userId,
      access_token_expires: accessTokenExpiresAt,
      refresh_token_expires: refreshTokenExpiresAt,
      session_active: true,
    };
  }
  async verifyAccessToken(token: string) {
    try {
      const decoded = jwt.verify(token, ENV.JWT_ACCESS_SECRET) as {
        sub: string;
      };
      const hashed = this.hashToken(token);

      const userAuth = await UserAuth.findOne({
        user: decoded.sub,
        access_token_hash: hashed,
      }).populate("user");

      if (!userAuth) {
        throw new ApplicationError(
          "Invalid access token",
          httpStatus.UNAUTHORIZED,
        );
      }

      if (
        userAuth.access_token_expires &&
        userAuth.access_token_expires < new Date()
      ) {
        throw new ApplicationError(
          "Access token expired",
          httpStatus.UNAUTHORIZED,
        );
      }

      return userAuth;
    } catch {
      throw new ApplicationError("Unauthorized", httpStatus.UNAUTHORIZED);
    }
  }
  async verifyRefreshToken(token: string) {
    const decoded = jwt.verify(token, ENV.JWT_REFRESH_SECRET) as {
      sub: string;
    };
    const hashed = this.hashToken(token);
    const userAuth = await UserAuth.findOne({
      user: decoded.sub,
      refresh_token_hash: hashed,
    }).populate("user");

    if (!userAuth) {
      throw new ApplicationError(
        "Invalid refresh token",
        httpStatus.UNAUTHORIZED,
      );
    }

    if (
      userAuth.refresh_token_expires &&
      userAuth.refresh_token_expires < new Date()
    ) {
      throw new ApplicationError(
        "Refresh token expired",
        httpStatus.UNAUTHORIZED,
      );
    }

    return userAuth;
  }
  async revokeTokens(userId: string) {
    await UserAuth.updateOne(
      { user: userId },
      {
        $set: {
          access_token_hash: null,
          refresh_token_hash: null,
          access_token_expires: null,
          refresh_token_expires: null,
        },
      },
    );

    return true;
  }
  async isPasswordValid(payload: { userId: string; password: string }) {
    const userAuth = await this.getUserAuth({
      user: payload.userId,
    });
    if (!userAuth) {
      throw new ApplicationError(
        "Could not authneticate",
        httpStatus.UNAUTHORIZED,
      );
    }
    const isValid = await comparePassword({
      password: payload.password,
      hashedPassword: userAuth.password,
    });
    if (!isValid) {
      throw new ApplicationError("Incorrect Password", httpStatus.UNAUTHORIZED);
    }
  }
}
export default new AuthService();
