import crypto from "crypto";
import jwt from "jsonwebtoken";
import { ClientSession } from "mongoose";
import { Response } from "express";
import httpStatus from "http-status";

import { ENV, IS_PROD } from "../../config";
import { ApplicationError } from "../../handlers";
import ManagerAuth from "./staff/models/manager-auth.model";

export class ManagerAuthService {
  hashToken = (token: string) => {
    return crypto.createHash("sha256").update(token).digest("hex");
  };

  async generateAuthTokens({
    managerId,
    res,
    session,
  }: {
    managerId: string;
    res: Response;
    session?: ClientSession;
  }) {
    const accessTokenExpiryMs = IS_PROD ? 5 * 60 * 1000 : 60 * 60 * 1000;

    const refreshTokenExpiryMs = 7 * 24 * 60 * 60 * 1000;

    const payload = {
      sub: managerId,
      type: "admin",
    };

    const accessToken = jwt.sign(payload, ENV.JWT_ACCESS_SECRET, {
      expiresIn: IS_PROD ? "5m" : "1h",
    });

    const refreshToken = jwt.sign(payload, ENV.JWT_REFRESH_SECRET, {
      expiresIn: "7d",
    });

    const accessTokenExpiresAt = new Date(Date.now() + accessTokenExpiryMs);

    const refreshTokenExpiresAt = new Date(Date.now() + refreshTokenExpiryMs);

    await ManagerAuth.findOneAndUpdate(
      {
        manager: managerId,
      },
      {
        access_token_hash: this.hashToken(accessToken),
        refresh_token_hash: this.hashToken(refreshToken),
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
      secure: true,
      sameSite: "none" as const,
    };

    res.cookie("admin_access_token", accessToken, {
      ...cookieOptions,
      path: "/",
      maxAge: accessTokenExpiryMs,
    });

    res.cookie("admin_refresh_token", refreshToken, {
      ...cookieOptions,
      path: "/",
      maxAge: refreshTokenExpiryMs,
    });

    return {
      authenticated: true,
      manager_id: managerId,
      access_token_expires: accessTokenExpiresAt,
      refresh_token_expires: refreshTokenExpiresAt,
      session_active: true,
    };
  }

  async verifyAccessToken(token: string) {
    try {
      const decoded = jwt.verify(token, ENV.JWT_ACCESS_SECRET) as {
        sub: string;
        type: string;
      };

      if (decoded.type !== "admin") {
        throw new Error();
      }

      const managerAuth = await ManagerAuth.findOne({
        manager: decoded.sub,
        access_token_hash: this.hashToken(token),
      }).populate({
        path: "manager",
        populate: {
          path: "role",
        },
      });

      if (!managerAuth) {
        throw new ApplicationError(
          "Invalid access token",
          httpStatus.UNAUTHORIZED,
        );
      }

      if (
        managerAuth.access_token_expires &&
        managerAuth.access_token_expires < new Date()
      ) {
        throw new ApplicationError(
          "Access token expired",
          httpStatus.UNAUTHORIZED,
        );
      }

      return managerAuth;
    } catch (error) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new ApplicationError("Unauthorized", httpStatus.UNAUTHORIZED);
    }
  }

  async verifyRefreshToken(token: string) {
    try {
      const decoded = jwt.verify(token, ENV.JWT_REFRESH_SECRET) as {
        sub: string;
        type: string;
      };

      if (decoded.type !== "admin") {
        throw new Error();
      }

      const managerAuth = await ManagerAuth.findOne({
        manager: decoded.sub,
        refresh_token_hash: this.hashToken(token),
      }).populate({
        path: "manager",
        populate: {
          path: "role",
        },
      });

      if (!managerAuth) {
        throw new ApplicationError(
          "Invalid refresh token",
          httpStatus.UNAUTHORIZED,
        );
      }

      if (
        managerAuth.refresh_token_expires &&
        managerAuth.refresh_token_expires < new Date()
      ) {
        throw new ApplicationError(
          "Refresh token expired",
          httpStatus.UNAUTHORIZED,
        );
      }

      return managerAuth;
    } catch (error) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new ApplicationError("Unauthorized", httpStatus.UNAUTHORIZED);
    }
  }

  async revokeTokens(managerId: string) {
    await ManagerAuth.updateOne(
      {
        manager: managerId,
      },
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
}

export default new ManagerAuthService();
