import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import { sendError } from "../../handlers";
import { IManager, IRole, ManagerStatus } from "./staff/models";
import { AdminPermissionKey } from "./staff/types";
import managerAuthService from "./manager.auth";
import Manager from "./staff/models/staff.model";

export interface ManagerRequest extends Request {
  manager?: IManager;
}

export const IS_MANAGER_AUTH =
  (permissions: AdminPermissionKey[] = []) =>
  async (
    req: ManagerRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const cookies = req.cookies;

    const accessToken = cookies?.admin_access_token;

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
      const managerAuth = await managerAuthService.verifyAccessToken(token);

      const manager = managerAuth.manager as IManager;

      if (!manager) {
        sendError({
          res,
          error: new Error("Manager not found"),
          statusCode: httpStatus.NOT_FOUND,
        });

        return;
      }

      if (manager.is_disabled) {
        sendError({
          res,
          error: new Error("Account disabled"),
          statusCode: httpStatus.FORBIDDEN,
        });

        return;
      }

      if (manager.status === ManagerStatus.BANNED) {
        sendError({
          res,
          error: new Error("Account banned"),
          statusCode: httpStatus.FORBIDDEN,
        });

        return;
      }

      const role = manager.role as IRole;

      if (!role) {
        sendError({
          res,
          error: new Error("No role assigned"),
          statusCode: httpStatus.FORBIDDEN,
        });

        return;
      }

      if (role.is_disabled) {
        sendError({
          res,
          error: new Error("Role disabled"),
          statusCode: httpStatus.FORBIDDEN,
        });

        return;
      }

      if (permissions.length > 0) {
        const hasPermissions = permissions.every((permission) =>
          role.permissions.includes(permission),
        );

        if (!hasPermissions) {
          sendError({
            res,
            error: new Error("Insufficient permissions"),
            statusCode: httpStatus.FORBIDDEN,
          });

          return;
        }
      }
      await Manager.findByIdAndUpdate(manager._id, {
        last_activity: new Date(),
      });
      req.manager = manager;
      next();
    } catch (error) {
      sendError({
        res,
        error: new Error("Failed to authenticate manager"),
        statusCode: httpStatus.FORBIDDEN,
      });

      return;
    }
  };
