import { Request, Response } from "express";
import httpStatus from "http-status";
import mongoose from "mongoose";
import crypto from "crypto";
import {
  ApplicationError,
  paginationSchema,
  sendError,
  sendSuccess,
  useAsyncHandler,
} from "../../../handlers";
import { comparePassword, hashPassword } from "../../../helpers";
import { ADMIN_PERMISSIONS } from "./constants";
import Manager, { ManagerStatus } from "./models/staff.model";
import staffService from "./staff.service";
import ManagerAuth from "./models/manager-auth.model";
import z from "zod";
import managerAuthService from "../manager.auth";
import emailService from "../../email/email.service";
import { ManagerInviteTemplate } from "../../email/templates/manager/invite.template";
import { ManagerRequest } from "../manager.guard";
import { ADMIN_PERMISSION_KEYS } from "./types";
import { ManagerPasswordResetTemplate } from "../../email/templates/manager/reset-pwd.template";
import Payment, { PaymentStatus } from "../../payment/models/payment.model";
import ChallengeAccount, {
  ChallengeAccountStatus,
} from "../../challenge/models/challenge-account.model";
import UserKyc, { KycStatus } from "../../kyc/models/kyc.model";
import {
  differenceInMilliseconds,
  endOfDay,
  endOfMonth,
  startOfDay,
  startOfMonth,
  sub,
  subMilliseconds,
} from "date-fns";

export class StaffController {
  initManager = useAsyncHandler(async (_req: Request, res: Response) => {
    const session = await mongoose.startSession();

    try {
      session.startTransaction();

      const existingManager = await Manager.findOne({
        email: "admin@safarifunded.com",
      }).session(session);

      if (existingManager) {
        throw new Error("Default manager already exists");
      }

      const allPermissions = ADMIN_PERMISSIONS.flatMap((group) =>
        group.permissions.map((permission) => permission.key),
      );

      const role = await staffService.createRole(
        {
          name: "Super Admin",
          description: "Full system access",
          permissions: allPermissions,
          is_disabled: false,
        },
        session,
      );

      const hashedPassword = await hashPassword("#SAF_AdminS3cre3t");

      const manager = await staffService.createStaff(
        {
          first_name: "SF",
          last_name: "Manager",
          email: "admin@safarifunded.com",
          role: role._id,
          is_disabled: false,
        },
        session,
      );
      await ManagerAuth.create(
        [
          {
            manager: manager._id,
            password: hashedPassword,
          },
        ],
        {
          session,
        },
      );
      await session.commitTransaction();
      return sendSuccess({
        res,
        message: "Default manager created successfully",
        data: {
          id: manager._id,
          email: manager.email,
        },
      });
    } catch (error) {
      await session.abortTransaction();

      return sendError({
        res,
        error,
      });
    } finally {
      await session.endSession();
    }
  });
  managerLogin = useAsyncHandler(async (req: Request, res: Response) => {
    try {
      const LoginValidator = z.object({
        email: z.string().email("Invalid email address").trim(),
        password: z
          .string()
          .min(8, "Password must be at least 8 characters long"),
      });

      const { email, password } = await LoginValidator.parse(req.body);
      const manager = await staffService.getStaff({ email });
      if (!manager) {
        throw new ApplicationError(
          "Password or Email is incorrect",
          httpStatus.NOT_FOUND,
        );
      }
      const managerAuth = await ManagerAuth.findOne({
        manager: manager._id,
      }).select("+password");
      if (!managerAuth) {
        throw new ApplicationError(
          "Unable to login. Please try again",
          httpStatus.BAD_REQUEST,
        );
      }
      const isPasswordValid = await comparePassword({
        password,
        hashedPassword: managerAuth.password,
      });
      if (!isPasswordValid) {
        throw new ApplicationError(
          "Password or Email is incorrect",
          httpStatus.BAD_REQUEST,
        );
      }
      if (manager.status === ManagerStatus.BANNED || manager.is_disabled) {
        throw new ApplicationError(
          "Your account has been banned. Please contact system administrator",
          httpStatus.BAD_REQUEST,
        );
      }
      const tokens = await managerAuthService.generateAuthTokens({
        managerId: manager._id.toString(),
        res,
      });
      return sendSuccess({
        res,
        message: "Login Successful",
        data: tokens,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  refreshToken = useAsyncHandler(async (req: Request, res: Response) => {
    try {
      const refreshToken = req.cookies?.refresh_token;

      if (!refreshToken) {
        throw new ApplicationError(
          "Refresh token is required",
          httpStatus.UNAUTHORIZED,
        );
      }

      const userAuth =
        await managerAuthService.verifyRefreshToken(refreshToken);

      const authStatus = await managerAuthService.generateAuthTokens({
        managerId: userAuth.manager._id.toString(),
        res,
      });

      return sendSuccess({
        res,
        message: "Token refreshed successfully",
        data: authStatus,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });

  logout = useAsyncHandler(async (req: Request, res: Response) => {
    try {
      const refreshToken = req.cookies?.refresh_token;

      if (!refreshToken) {
        throw new ApplicationError(
          "Refresh token is required",
          httpStatus.UNAUTHORIZED,
        );
      }

      const userAuth =
        await managerAuthService.verifyRefreshToken(refreshToken);
      await managerAuthService.revokeTokens(userAuth.manager._id.toString());
      return sendSuccess({
        res,
        message: "Logged out successfully",
        data: null,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  inviteStaff = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    const session = await mongoose.startSession();

    try {
      session.startTransaction();
      const InviteValidator = z.object({
        first_name: z.string().min(1),
        last_name: z.string().min(1),
        email: z.string().email(),
        role: z.string().min(1),
      });

      const { first_name, last_name, email, role } = InviteValidator.parse(
        req.body,
      );

      const existingManager = await Manager.findOne({
        email,
      }).session(session);

      if (existingManager) {
        throw new ApplicationError(
          "Staff with this email already exists",
          httpStatus.CONFLICT,
        );
      }

      const roleExists = await staffService.getRole({
        _id: role,
        is_disabled: false,
      });

      if (!roleExists) {
        throw new ApplicationError(
          "Invalid role selected",
          httpStatus.BAD_REQUEST,
        );
      }

      const temporaryPassword = crypto.randomBytes(8).toString("hex");

      const hashedPassword = await hashPassword(temporaryPassword);

      const manager = await staffService.createStaff(
        {
          first_name,

          last_name,

          email,

          role: roleExists._id,

          status: ManagerStatus.ACTIVE,

          is_disabled: false,
        },

        session,
      );

      await ManagerAuth.create(
        [
          {
            manager: manager._id,
            password: hashedPassword,
          },
        ],
        {
          session,
        },
      );
      await session.commitTransaction();
      await emailService.useEmailQueue({
        to: email,
        subject: "Staff Account Invitation",
        html: ManagerInviteTemplate({
          user: manager,
          params: { password: temporaryPassword },
        }),
      });

      return sendSuccess({
        res,
        message: "Staff invitation sent successfully",
        data: {
          id: manager._id,
          email: manager.email,
        },
      });
    } catch (error) {
      await session.abortTransaction();
      return sendError({
        res,
        error,
      });
    } finally {
      await session.endSession();
    }
  });
  createRole = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    try {
      const RoleValidator = z.object({
        name: z.string().min(2).trim(),
        description: z.string().optional(),
        permissions: z.array(z.enum(ADMIN_PERMISSION_KEYS)).default([]),
      });

      const { name, description, permissions } = RoleValidator.parse(req.body);

      const existingRole = await staffService.getRole({
        name: {
          $regex: `^${name}$`,
          $options: "i",
        },
      });

      if (existingRole) {
        throw new ApplicationError("Role already exists", httpStatus.CONFLICT);
      }

      const role = await staffService.createRole({
        name,
        description,
        permissions,
        is_disabled: false,
      });

      return sendSuccess({
        res,
        message: "Role created successfully",
        data: role,
        statusCode: httpStatus.CREATED,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  updateRole = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    try {
      const RoleValidator = z.object({
        name: z.string().min(2).trim().optional(),
        description: z.string().optional(),
        permissions: z.array(z.enum(ADMIN_PERMISSION_KEYS)).optional(),
      });
      const { role_id: id } = z
        .object({
          role_id: z.string().min(1),
        })
        .parse(req.params);
      const payload = RoleValidator.parse(req.body);
      const role = await staffService.getRole({
        _id: id,
      });
      if (!role) {
        throw new ApplicationError("Role not found", httpStatus.NOT_FOUND);
      }

      if (payload.name) {
        const existingRole = await staffService.getRole({
          name: {
            $regex: `^${payload.name}$`,
            $options: "i",
          },
          _id: {
            $ne: id,
          },
        });

        if (existingRole) {
          throw new ApplicationError(
            "Role already exists",
            httpStatus.CONFLICT,
          );
        }
      }

      const updatedRole = await staffService.updateRole(
        {
          _id: id,
        },
        payload,
      );

      return sendSuccess({
        res,
        message: "Role updated successfully",
        data: updatedRole,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  getRole = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    try {
      const { role_id: id } = z
        .object({
          role_id: z.string().min(1),
        })
        .parse(req.params);
      const role = await staffService.getRole({
        _id: id,
      });
      if (!role) {
        throw new ApplicationError("Role not found", httpStatus.NOT_FOUND);
      }

      return sendSuccess({
        res,
        message: "Role fetched successfully",
        data: role,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  addPermissionsToRole = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const { role_id } = z
          .object({
            role_id: z.string().min(1),
          })
          .parse(req.params);

        const { permissions } = z
          .object({
            permissions: z
              .array(z.enum(ADMIN_PERMISSION_KEYS))
              .min(1, "At least one permission is required"),
          })
          .parse(req.body);

        const role = await staffService.getRole({
          _id: role_id,
        });

        if (!role) {
          throw new ApplicationError("Role not found", httpStatus.NOT_FOUND);
        }

        const updatedRole = await staffService.updateRole(
          {
            _id: role_id,
          },
          {
            $addToSet: {
              permissions: {
                $each: permissions,
              },
            },
          },
        );

        return sendSuccess({
          res,
          message: "Permissions added successfully",
          data: updatedRole,
        });
      } catch (error) {
        return sendError({
          res,
          error,
        });
      }
    },
  );
  removePermissionsFromRole = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const { role_id } = z
          .object({
            role_id: z.string().min(1),
          })
          .parse(req.params);

        const { permissions } = z
          .object({
            permissions: z
              .array(z.enum(ADMIN_PERMISSION_KEYS))
              .min(1, "At least one permission is required"),
          })
          .parse(req.body);

        const role = await staffService.getRole({
          _id: role_id,
        });

        if (!role) {
          throw new ApplicationError("Role not found", httpStatus.NOT_FOUND);
        }

        const updatedRole = await staffService.updateRole(
          {
            _id: role_id,
          },
          {
            $pullAll: {
              permissions,
            },
          },
        );

        return sendSuccess({
          res,
          message: "Permissions removed successfully",
          data: updatedRole,
        });
      } catch (error) {
        return sendError({
          res,
          error,
        });
      }
    },
  );
  toggleRole = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    try {
      const { role_id: id } = z
        .object({
          role_id: z.string().min(1),
        })
        .parse(req.params);

      const role = await staffService.getRole({
        _id: id,
      });

      if (!role) {
        throw new ApplicationError("Role not found", httpStatus.NOT_FOUND);
      }

      const updatedRole = await staffService.updateRole(
        {
          _id: id,
        },
        {
          is_disabled: !role.is_disabled,
        },
      );

      return sendSuccess({
        res,
        message: `Role ${
          updatedRole.is_disabled ? "disabled" : "enabled"
        } successfully`,
        data: updatedRole,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  getRoles = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    try {
      const query = paginationSchema.parse(req.query);
      const roles = await staffService.getRoles({}, query);

      return sendSuccess({
        res,
        data: roles,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  getAllStaff = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    try {
      const querySchema = paginationSchema.extend({
        status: z.nativeEnum(ManagerStatus).optional(),
      });

      const { search, status, ...otherQuery } = querySchema.parse(req.query);

      const filters: Record<string, any> = {};

      if (status) {
        filters.status = status;
      }

      if (search) {
        filters.$or = [
          {
            first_name: {
              $regex: search,
              $options: "i",
            },
          },
          {
            last_name: {
              $regex: search,
              $options: "i",
            },
          },
          {
            email: {
              $regex: search,
              $options: "i",
            },
          },
        ];
      }

      const staffs = await staffService.getStaffs(filters, otherQuery);

      return sendSuccess({
        res,
        message: "Staff fetched successfully",
        data: staffs,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  resetStaffPassword = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const { manager_id: id } = z
          .object({
            manager_id: z.string().min(1),
          })
          .parse(req.params);

        const manager = await staffService.getStaff({
          _id: id,
        });

        if (!manager) {
          throw new ApplicationError("Staff not found", httpStatus.NOT_FOUND);
        }

        const temporaryPassword = crypto.randomBytes(8).toString("hex");

        const hashedPassword = await hashPassword(temporaryPassword);

        const managerAuth = await ManagerAuth.findOneAndUpdate(
          {
            manager: manager._id,
          },
          {
            password: hashedPassword,
            access_token_hash: null,
            refresh_token_hash: null,
            access_token_expires: null,
            refresh_token_expires: null,
          },
          {
            returnDocument: "after",
          },
        );

        if (!managerAuth) {
          throw new ApplicationError(
            "Staff authentication record not found",
            httpStatus.NOT_FOUND,
          );
        }

        await emailService.useEmailQueue({
          to: manager.email,
          subject: "Admin Account Password Reset",
          html: ManagerPasswordResetTemplate({
            user: manager,
            params: {
              password: temporaryPassword,
            },
          }),
        });

        return sendSuccess({
          res,
          message: "Staff password reset email sent successfully",
          data: {},
        });
      } catch (error) {
        return sendError({
          res,
          error,
        });
      }
    },
  );
  changeStaffRole = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const ParamsValidator = z.object({
          manager_id: z.string().min(1),
        });

        const BodyValidator = z.object({
          role_id: z.string().min(1),
        });

        const { manager_id: id } = ParamsValidator.parse(req.params);
        const { role_id: role } = BodyValidator.parse(req.body);

        const manager = await staffService.getStaff({
          _id: id,
        });

        if (!manager) {
          throw new ApplicationError("Staff not found", httpStatus.NOT_FOUND);
        }

        const selectedRole = await staffService.getRole({
          _id: role,
          is_disabled: false,
        });

        if (!selectedRole) {
          throw new ApplicationError(
            "Invalid or disabled role",
            httpStatus.BAD_REQUEST,
          );
        }

        const updatedManager = await staffService.updateStaff(
          {
            _id: id,
          },
          {
            role: selectedRole._id,
          },
        );

        return sendSuccess({
          res,
          message: "Staff role updated successfully",
          data: updatedManager,
        });
      } catch (error) {
        return sendError({
          res,
          error,
        });
      }
    },
  );
  toggleStaff = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    try {
      const { manager_id: id } = z
        .object({
          manager_id: z.string().min(1),
        })
        .parse(req.params);

      const staff = await staffService.getStaff({
        _id: id,
      });

      if (!staff) {
        throw new ApplicationError("Staff not found", httpStatus.NOT_FOUND);
      }

      const updatedStaff = await staffService.updateStaff(
        {
          _id: id,
        },
        {
          is_disabled: !staff.is_disabled,
        },
      );

      if (updatedStaff.is_disabled) {
        await managerAuthService.revokeTokens(updatedStaff._id.toString());
      }

      return sendSuccess({
        res,
        message: `Staff ${
          updatedStaff.is_disabled ? "disabled" : "enabled"
        } successfully`,
        data: updatedStaff,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  getStaff = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    try {
      const { manager_id: id } = z
        .object({
          manager_id: z.string().min(1),
        })
        .parse(req.params);

      const staff = await staffService.getStaff({
        _id: id,
      });

      if (!staff) {
        throw new ApplicationError("Staff not found", httpStatus.NOT_FOUND);
      }

      return sendSuccess({
        res,
        message: "Staff fetched successfully",
        data: staff,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  getStaffProfile = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const staff = await staffService.getStaff({
          _id: req.manager!._id,
        });

        if (!staff) {
          throw new ApplicationError("Staff not found", httpStatus.NOT_FOUND);
        }

        return sendSuccess({
          res,
          message: "Staff fetched successfully",
          data: staff,
        });
      } catch (error) {
        return sendError({
          res,
          error,
        });
      }
    },
  );
  getStaffSummary = useAsyncHandler(
    async (_req: ManagerRequest, res: Response) => {
      try {
        const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);

        const [totalStaff, activeStaff, suspendedStaff, onlineStaff] =
          await Promise.all([
            Manager.countDocuments(),
            Manager.countDocuments({
              is_disabled: false,
            }),
            Manager.countDocuments({
              is_disabled: true,
            }),
            Manager.countDocuments({
              last_activity: {
                $gte: twoMinutesAgo,
              },
            }),
          ]);

        return sendSuccess({
          res,
          message: "Staff summary fetched successfully",
          data: {
            total: totalStaff,
            active: activeStaff,
            suspended: suspendedStaff,
            online: onlineStaff,
          },
        });
      } catch (error) {
        return sendError({
          res,
          error,
        });
      }
    },
  );
  getDashboardOverview = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const { start_date, end_date } = paginationSchema.parse(req.query);

        const now = new Date();

        const startDate = start_date
          ? startOfDay(new Date(start_date))
          : startOfMonth(now);

        const endDate = end_date
          ? endOfDay(new Date(end_date))
          : endOfMonth(now);

        const periodLength = differenceInMilliseconds(endDate, startDate);

        const previousStartDate = subMilliseconds(startDate, periodLength);

        const previousEndDate = subMilliseconds(endDate, periodLength);

        const [
          currentRevenue,
          previousRevenue,

          currentTraders,
          previousTraders,

          currentKyc,
          previousKyc,
        ] = await Promise.all([
          Payment.aggregate([
            {
              $match: {
                status: PaymentStatus.SUCCESS,
                created_at: {
                  $gte: startDate,
                  $lte: endDate,
                },
              },
            },
            {
              $group: {
                _id: null,
                count: {
                  $sum: 1,
                },
                value: {
                  $sum: "$amount_usd",
                },
              },
            },
          ]),

          Payment.aggregate([
            {
              $match: {
                status: PaymentStatus.SUCCESS,
                created_at: {
                  $gte: previousStartDate,
                  $lte: previousEndDate,
                },
              },
            },
            {
              $group: {
                _id: null,
                count: {
                  $sum: 1,
                },
                value: {
                  $sum: "$amount_usd",
                },
              },
            },
          ]),

          ChallengeAccount.aggregate([
            {
              $match: {
                status: ChallengeAccountStatus.ACTIVE,
                created_at: {
                  $gte: startDate,
                  $lte: endDate,
                },
              },
            },
            {
              $group: {
                _id: "$user",
              },
            },
            {
              $count: "count",
            },
          ]),

          ChallengeAccount.aggregate([
            {
              $match: {
                status: ChallengeAccountStatus.ACTIVE,
                created_at: {
                  $gte: previousStartDate,
                  $lte: previousEndDate,
                },
              },
            },
            {
              $group: {
                _id: "$user",
              },
            },
            {
              $count: "count",
            },
          ]),

          UserKyc.aggregate([
            {
              $match: {
                status: KycStatus.PENDING,
                created_at: {
                  $gte: startDate,
                  $lte: endDate,
                },
              },
            },
            {
              $count: "count",
            },
          ]),

          UserKyc.aggregate([
            {
              $match: {
                status: "pending",
                created_at: {
                  $gte: previousStartDate,
                  $lte: previousEndDate,
                },
              },
            },
            {
              $count: "count",
            },
          ]),
        ]);

        const calculateGrowth = (current: number, previous: number) => {
          if (previous === 0) {
            return current > 0 ? 100 : 0;
          }

          return Number((((current - previous) / previous) * 100).toFixed(2));
        };

        const revenue = currentRevenue[0] || {
          count: 0,
          value: 0,
        };

        const previousRevenueData = previousRevenue[0] || {
          count: 0,
          value: 0,
        };

        const activeTraders = currentTraders[0]?.count || 0;

        const previousActiveTraders = previousTraders[0]?.count || 0;

        const pendingKyc = currentKyc[0]?.count || 0;

        const previousPendingKyc = previousKyc[0]?.count || 0;

        return sendSuccess({
          res,
          message: "Overview fetched successfully",
          data: {
            revenue: {
              count: revenue.count,
              value: revenue.value,
              growth: calculateGrowth(revenue.value, previousRevenueData.value),
            },

            active_traders: {
              count: activeTraders,
              value: activeTraders,
              growth: calculateGrowth(activeTraders, previousActiveTraders),
            },

            pending_kyc: {
              count: pendingKyc,
              value: pendingKyc,
              growth: calculateGrowth(pendingKyc, previousPendingKyc),
            },
          },
        });
      } catch (error) {
        return sendError({
          res,
          error,
        });
      }
    },
  );
  getPermissions = useAsyncHandler(async (_req: Request, res: Response) => {
    return sendSuccess({
      res,
      data: ADMIN_PERMISSIONS,
    });
  });
}

export default new StaffController();
