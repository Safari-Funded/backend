import { Router } from "express";
import { IS_USER_AUTH } from "../../middlewares";
import discountController from "./discount.controller";

export const discountRoutes = Router();
// discountRoutes.post("/", discountController.createDiscount);
