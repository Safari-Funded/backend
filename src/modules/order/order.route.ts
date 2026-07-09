import { Router } from "express";
import { IS_USER_AUTH } from "../../middlewares";
import orderController from "./order.controller";
import { IS_MANAGER_AUTH } from "../manager/manager.guard";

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
orderRoutes.get(
  "/summary",
  IS_MANAGER_AUTH(["order.view"]),
  orderController.getOrderSummary,
);
orderRoutes.get(
  "/manager/all",
  IS_MANAGER_AUTH(["order.view"]),
  orderController.getOrders,
);
orderRoutes.post(
  "/manager/:order_id/verify",
  IS_MANAGER_AUTH(["order.manage"]),
  orderController.verifyOrder,
);
orderRoutes.get(
  "/manager/:order_id",
  IS_MANAGER_AUTH(["order.view"]),
  orderController.getOrder,
);
