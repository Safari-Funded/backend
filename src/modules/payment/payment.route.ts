import { Router } from "express";
import { IS_USER_AUTH } from "../../middlewares";
import paymentController from "./payment.controller";

export const paymentRoutes = Router();
paymentRoutes.post("/webhook/korapay", paymentController.handleKorapayWebhook);
paymentRoutes.post(
  "/webhook/transactpay",
  paymentController.handleTransactpayWebhook,
);
paymentRoutes.post("/webhook/m2p/:ref", paymentController.handleM2Pwebhook);
