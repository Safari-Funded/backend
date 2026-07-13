import { Request, Response } from "express";
import {
  ApplicationError,
  sendError,
  sendSuccess,
  useAsyncHandler,
  useLogger,
} from "../../handlers";
import crypto from "crypto";
import { ENV } from "../../config";
import httpStatus from "http-status";
import { IKorapayCheckoutWebhookPayload } from "../shared/korapay/types";
import { paymentQueue } from "./payment.queue";
import { ITransactPayOrderPaymentResponse } from "../shared/transactpay/types";
import transactpayService from "../shared/transactpay/transactpay.service";
import match2payService from "../shared/match2pay/match2pay.service";
import { IM2PCallbackResponse, M2PStatus } from "../shared/match2pay/types";
class PaymentController {
  handleKorapayWebhook = useAsyncHandler(
    async (req: Request, res: Response) => {
      try {
        const body = req.body as unknown as IKorapayCheckoutWebhookPayload;
        const hash = crypto
          .createHmac("sha256", ENV.KORAPAY_SK)
          .update(JSON.stringify(body.data))
          .digest("hex");
        if (hash != req.headers["x-korapay-signature"]) {
          throw new ApplicationError("Invalid Hash!", httpStatus.UNAUTHORIZED);
        }
        if (body.event === "charge.success" && body.data.status === "success") {
          await paymentQueue.add("processCharge", {
            reference: body.data.reference,
          });
          console.log(
            { reference: body.data.reference },
            "Payment Queued for processing via Korapay",
          );
        }
        return sendSuccess({ res, message: "Webhook received", data: {} });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
  handleTransactpayWebhook = useAsyncHandler(
    async (req: Request, res: Response) => {
      try {
        const webhookData = req.body
          .data as unknown as ITransactPayOrderPaymentResponse;
        if (!webhookData)
          throw new ApplicationError("No webhook data", httpStatus.BAD_REQUEST);
        const paymentConfirmation = await transactpayService.verifyPayment(
          webhookData.orderReference,
        );
        if (
          paymentConfirmation &&
          paymentConfirmation.status === "Successful"
        ) {
          await paymentQueue.add("processCharge", {
            reference: webhookData.orderReference,
          });
          console.log(
            { reference: webhookData.orderReference },
            "Payment Queued for processing via Transactpay",
          );
        }
        return sendSuccess({ res, message: "Webhook received", data: {} });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
  handleM2Pwebhook = useAsyncHandler(async (req: Request, res: Response) => {
    try {
      const body = req.body as unknown as IM2PCallbackResponse;
      if (body.status === M2PStatus.DONE) {
        const isValid = match2payService.verifyCallbackSignature(req.headers, {
          transactionAmount: body.transactionAmount,
          transactionCurrency: body.transactionCurrency,
          status: body.status,
        });
        if (isValid && req.params.ref) {
          await paymentQueue.add("processCharge", {
            reference: String(req.params.ref),
          });
          console.log(
            { reference: String(req.params.ref) },
            "Payment Queued for processing via M2P",
          );
        }
      }
      return sendSuccess({
        res,
        message: "Webhook received",
        data: {},
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });
}
export default new PaymentController();
