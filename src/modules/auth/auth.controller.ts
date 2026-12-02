import { ENV } from "../../config";
import { Request, Response } from "express";
import {
  ApplicationError,
  sendError,
  sendSuccess,
  useAsyncHandler,
} from "../../handlers";
import mongoose from "mongoose";
import z from "zod";
import User, { IUser, UserStatus } from "../user/models/user.model";
import httpStatus from "http-status";
import { comparePassword, hashPassword } from "../../helpers";
import UserAuth from "./models/user-auth.model";
import metaService from "../meta/meta.service";
import authService from "./auth.service";
import { OtpPurpose } from "./models";
import emailService from "../email/email.service";
import {
  ForgotPasswordTemplate,
  OtpTemplate,
  PasswordResetSuccessTemplate,
  WelcomeTemplate,
} from "../email/templates";
import userService from "../user/user.service";
import matchtradeService from "../shared/matchtrade/matchtrade.service";
import Affiliate from "../affiliate/models/affiliate.model";
import resendService from "../shared/resend/resend.service";

export class AuthController {
  loginAccount = useAsyncHandler(async (req: Request, res: Response) => {
    try {
      const userLoginValidator = z.object({
        email: z.string().email("Invalid email address").trim(),
        password: z
          .string()
          .min(8, "Password must be at least 8 characters long"),
      });

      const { email, password } = await userLoginValidator.parse(req.body);
      const user = await userService.getUser({ email });
      if (!user) {
        throw new ApplicationError(
          "Password or Email is incorrect",
          httpStatus.NOT_FOUND,
        );
      }
      const userAuth = await authService.getUserAuth({
        user: user._id,
      });
      if (!userAuth) {
        throw new ApplicationError(
          "Unable to login. Please try again",
          httpStatus.BAD_REQUEST,
        );
      }
      const isPasswordValid = await comparePassword({
        password,
        hashedPassword: userAuth.password,
      });
      if (!isPasswordValid) {
        throw new ApplicationError(
          "Password or Email is incorrect",
          httpStatus.BAD_REQUEST,
        );
      }
      if (user.status === UserStatus.NEW) {
        return sendSuccess({
          res,
          message: "Please verify your email",
          data: {
            needs_verification: true,
          },
        });
      }
      if (user.status === UserStatus.BANNED) {
        throw new ApplicationError(
          "Your account has been banned. Please contact support",
          httpStatus.BAD_REQUEST,
        );
      }
      const tokens = await authService.generateAuthTokens({
        userId: user._id.toString(),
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
  registerAccount = useAsyncHandler(async (req: Request, res: Response) => {
    const session = await mongoose.startSession();
    try {
      const signupSchema = z
        .object({
          first_name: z
            .string({ required_error: "First name is required" })
            .min(2, "First name must be at least 2 characters")
            .max(50, "First name must not exceed 50 characters")
            .trim()
            .toLowerCase(),
          last_name: z
            .string({ required_error: "Last name is required" })
            .min(2, "Last name must be at least 2 characters")
            .max(50, "Last name must not exceed 50 characters")
            .trim()
            .toLowerCase(),
          email: z
            .string({ required_error: "Email is required" })
            .email("Please provide a valid email address")
            .trim()
            .toLowerCase(),
          phone_number: z
            .string()
            .trim()
            .refine((val) => !val || /^[0-9+]{7,15}$/.test(val), {
              message: "Please provide a valid phone number",
            }),
          country: z.string().min(2, "Country is required"),
          password: z
            .string({ required_error: "Password is required" })
            .min(8, "Password must be at least 8 characters long")
            .max(100, "Password must not exceed 100 characters")
            .refine(
              (val) =>
                /[A-Z]/.test(val) && /[a-z]/.test(val) && /[0-9]/.test(val),
              {
                message:
                  "Password must include uppercase, lowercase letters and a number",
              },
            ),
          confirm_password: z
            .string({ required_error: "Please confirm your password" })
            .min(8, "Confirm password must be at least 8 characters long"),
          ref: z.string().optional().nullable(),
        })
        .refine((data) => data.password === data.confirm_password, {
          message: "Passwords do not match",
          path: ["confirm_password"],
        });
      const body = signupSchema.parse(req.body);
      const validCountry = await metaService.getSingleCountry(body.country);
      if (!validCountry) {
        throw new ApplicationError("Country not found", httpStatus.NOT_FOUND);
      }

      if (await User.isEmailTaken(body.email)) {
        throw new ApplicationError(
          "Email already registered",
          httpStatus.CONFLICT,
        );
      }
      if (await User.isPhoneTaken(body.phone_number)) {
        throw new ApplicationError(
          "Phone Number already registered",
          httpStatus.CONFLICT,
        );
      }
      let referredBy: any = null;
      if (body.ref) {
        const affiliate = await Affiliate.findOne({
          code: body.ref.toUpperCase(),
        });

        if (affiliate) {
          referredBy = affiliate._id;
        }
      }
      const { user, code } = await session.withTransaction(async () => {
        const [createdUser] = await User.create(
          [
            {
              ...body,
              referred_by: referredBy,
            },
          ],
          { session },
        );

        const hashedPass = await hashPassword(body.password);

        await UserAuth.create(
          [
            {
              user: createdUser._id,
              password: hashedPass,
            },
          ],
          { session },
        );

        const code = await authService.generateOtp({
          user: createdUser,
          purpose: OtpPurpose.EMAIL_VERIFICATION,
        });

        return {
          user: createdUser,
          code,
        };
      });

      if (ENV.ACCOUNT_PROVIDER === "matchtrade") {
        const mtr = await matchtradeService.createAndReturnAccountUuid(
          user,
          body.password,
        );

        await userService.updateUser({ _id: user._id }, { mtr_ref: mtr.uuid });
      }

      emailService.useEmailQueue({
        to: user.email,
        subject: "Account Verification Code",
        html: OtpTemplate({
          user,
          params: { code },
        }),
      });
      resendService.sendEvent({
        event: "Account Created",
        email: user.email,
        payload: {
          signed_up_at: new Date(),
        },
      });
      return sendSuccess({
        res,
        message: "Account Created Successfully. Proceed to verify email",
        data: user,
      });
    } catch (error) {
      return sendError({ res, error });
    } finally {
      session.endSession();
    }
  });
  sendEmailVerificationOtp = useAsyncHandler(
    async (req: Request, res: Response) => {
      try {
        const resendOtpSchema = z.object({
          email: z.string().email("Invalid email address"),
        });
        const { email } = resendOtpSchema.parse(req.body);
        const user = await userService.getUser({
          email,
        });
        if (!user) {
          throw new ApplicationError(
            `No account found for ${email}`,
            httpStatus.NOT_FOUND,
          );
        }
        if (user.status === UserStatus.VERIFIED) {
          throw new ApplicationError(
            "User Already Verified",
            httpStatus.BAD_REQUEST,
          );
        }
        const code = await authService.generateOtp({
          user,
          purpose: OtpPurpose.EMAIL_VERIFICATION,
        });
        await emailService.useEmailQueue({
          to: user.email,
          subject: "Account Verification Code",
          html: OtpTemplate({
            user,
            params: { code },
          }),
        });
        return sendSuccess({
          res,
          message: "OTP Sent to email",
          data: null,
        });
      } catch (error) {
        return sendError({
          res,
          error,
        });
      }
    },
  );
  verifyOtp = useAsyncHandler(async (req: Request, res: Response) => {
    try {
      const otpValidationSchema = z.object({
        email: z.string().email("Invalid email address"),
        code: z
          .string()
          .min(6, "OTP should be at least 6 characters")
          .max(6, "OTP should be 6 characters"),
      });
      const { email, code } = await otpValidationSchema.parse(req.body);
      const otpResult = await authService.verifyOtp({
        email,
        code,
        purpose: OtpPurpose.EMAIL_VERIFICATION,
      });

      if (!otpResult) {
        throw new ApplicationError(
          "OTP expired or invalid",
          httpStatus.BAD_REQUEST,
        );
      }
      await emailService.useEmailQueue({
        to: otpResult.email,
        subject: "Welcome to Safari Funded",
        html: WelcomeTemplate({
          user: otpResult,
          params: {},
        }),
      });
      const tokens = await authService.generateAuthTokens({
        userId: otpResult._id.toString(),
        res,
      });
      return sendSuccess({
        res,
        message: "Account Verified Successfully",
        data: tokens,
      });
    } catch (err) {
      return sendError({ error: err, res });
    }
  });
  requestPasswordReset = useAsyncHandler(
    async (req: Request, res: Response) => {
      try {
        const resendOtpSchema = z.object({
          email: z.string().email("Invalid email address"),
        });
        const { email } = resendOtpSchema.parse(req.body);
        const user = await userService.getUser({
          email,
        });
        if (!user) {
          throw new ApplicationError(
            `No account found for ${email}`,
            httpStatus.NOT_FOUND,
          );
        }
        const code = await authService.generateOtp({
          user,
          purpose: OtpPurpose.PASSWORD_RESET,
        });
        await emailService.useEmailQueue({
          to: user.email,
          subject: "Password Reset",
          html: ForgotPasswordTemplate({
            user,
            params: { code },
          }),
        });
        return sendSuccess({
          res,
          message: "OTP Sent to email",
          data: null,
        });
      } catch (error) {
        return sendError({
          res,
          error,
        });
      }
    },
  );
  resetPassword = useAsyncHandler(async (req: Request, res: Response) => {
    try {
      const passwordResetSchema = z
        .object({
          email: z
            .string()
            .min(1, { message: "Email address is required" })
            .email({ message: "Please enter a valid email address" }),

          code: z.string().trim().length(6, {
            message: "OTP must be exactly 6 digits",
          }),

          password: z
            .string()
            .min(8, {
              message: "Password must be at least 8 characters long",
            })
            .regex(/[A-Z]/, {
              message: "Password must contain at least one uppercase letter",
            })
            .regex(/[a-z]/, {
              message: "Password must contain at least one lowercase letter",
            })
            .regex(/[0-9]/, {
              message: "Password must contain at least one number",
            })
            .regex(/[\W_]/, {
              message: "Password must contain at least one special character",
            }),

          confirm_password: z.string().min(1, {
            message: "Please confirm your password",
          }),
        })
        .refine((data) => data.password === data.confirm_password, {
          message: "Passwords do not match",
          path: ["confirm_password"],
        });
      const { email, password, code } = await passwordResetSchema.parse(
        req.body,
      );
      const otpResult = await authService.verifyOtp({
        email,
        code,
        purpose: OtpPurpose.PASSWORD_RESET,
      });
      if (!otpResult) {
        throw new ApplicationError(
          "Invalid or Expired OTP",
          httpStatus.BAD_REQUEST,
        );
      }
      const userAuth = await authService.getUserAuth({ user: otpResult._id });
      if (!userAuth) {
        throw new ApplicationError(
          "Could not reset password. Please try again",
          httpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      const hashedPassword = await hashPassword(password);
      await authService.updateUserAuth(
        { _id: userAuth._id },
        {
          password: hashedPassword,
        },
      );
      const user = userAuth.user as IUser;
      await authService.revokeTokens(userAuth.user._id.toString());
      await emailService.useEmailQueue({
        to: user.email,
        subject: "Password Reset Successful",
        html: PasswordResetSuccessTemplate({
          user,
        }),
      });
      return sendSuccess({
        res,
        message: "Password Updated Successfully",
        data: null,
      });
    } catch (err) {
      return sendError({ error: err, res });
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

      const userAuth = await authService.verifyRefreshToken(refreshToken);

      const authStatus = await authService.generateAuthTokens({
        userId: userAuth.user._id.toString(),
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

      const userAuth = await authService.verifyRefreshToken(refreshToken);
      await authService.revokeTokens(userAuth.user._id.toString());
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
}
export default new AuthController();
