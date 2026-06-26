import { Router } from "express";
import authController from "./auth.controller";

export const authRoutes = Router();

authRoutes.post("/login", authController.loginAccount);
authRoutes.post("/register", authController.registerAccount);

authRoutes.post("/verify-email-otp", authController.verifyOtp);
authRoutes.post("/resend-email-otp", authController.sendEmailVerificationOtp);

authRoutes.post("/forgot-password", authController.requestPasswordReset);
authRoutes.post("/reset-password", authController.resetPassword);

authRoutes.post("/refresh-token", authController.refreshToken);
authRoutes.post("/logout", authController.logout);
