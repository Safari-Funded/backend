import { Router } from "express";
import { IS_USER_AUTH } from "../../middlewares";
import orderController from "./order.controller";

export const orderRoutes = Router();
orderRoutes.get("/lookup", orderController.lookupOrder);
orderRoutes.get(
  "/gateways",
  IS_USER_AUTH(),
  orderController.getPaymentGateways,
);
orderRoutes.get("/rates", IS_USER_AUTH(), orderController.getExchangeRate);
orderRoutes.post(
  "/apply-discount",
  IS_USER_AUTH(),
  orderController.getOrderPricingPreview,
);
orderRoutes.post("/new", IS_USER_AUTH(), orderController.createNewOrder);
