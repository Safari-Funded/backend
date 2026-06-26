import { Router } from "express";
import { metaRoutes } from "../modules/meta/meta.route";
import { authRoutes } from "../modules/auth/auth.route";
import { userRoutes } from "../modules/user/user.route";

const router = Router();
router.use("/meta", metaRoutes);
router.use("/auth", authRoutes);
router.use("/users", userRoutes);
export const appRoutes = router;
