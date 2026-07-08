import { Router } from "express";
import discountController from "./discount.controller";
import { IS_MANAGER_AUTH } from "../manager/manager.guard";
import { IS_USER_AUTH } from "../../middlewares";

export const discountRoutes = Router();
discountRoutes.post(
  "/",
  IS_MANAGER_AUTH(["discount.create"]),
  discountController.createDiscount,
);

discountRoutes.get(
  "/",
  IS_MANAGER_AUTH(["discount.view"]),
  discountController.getDiscounts,
);

discountRoutes.get(
  "/:discountId",
  IS_MANAGER_AUTH(["discount.view"]),
  discountController.getDiscount,
);

discountRoutes.patch(
  "/:discountId",
  IS_MANAGER_AUTH(["discount.update"]),
  discountController.updateDiscount,
);

discountRoutes.delete(
  "/:discountId",
  IS_MANAGER_AUTH(["discount.delete"]),
  discountController.deleteDiscount,
);

discountRoutes.get(
  "/validate/:code",
  IS_MANAGER_AUTH([]),
  discountController.validateDiscount,
);
