import { Router } from "express";
import { IS_USER_AUTH } from "../middlewares";
import { metaRoutes } from "../modules/meta/meta.route";
import { authRoutes } from "../modules/auth/auth.route";
import { userRoutes } from "../modules/user/user.route";
import { mediaRoutes } from "../modules/media/media.route";
import { kycRoutes } from "../modules/kyc/kyc.route";
import { payoutAccountRoutes } from "../modules/payout-account/payout-account.route";

const router = Router();
router.use("/meta", metaRoutes);
router.use("/auth", authRoutes);
router.use("/users", IS_USER_AUTH(), userRoutes);
router.use("/media", IS_USER_AUTH(), mediaRoutes);
router.use("/kyc", IS_USER_AUTH(), kycRoutes);
router.use("/payout-account", IS_USER_AUTH(), payoutAccountRoutes);
export const appRoutes = router;
