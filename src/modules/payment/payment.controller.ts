import { Request, Response } from "express";
import {
  ApplicationError,
  sendError,
  sendSuccess,
  useAsyncHandler,
} from "../../handlers";
import crypto from "crypto";
import { ENV } from "../../config";
import httpStatus from "http-status";
import { IKorapayCheckoutWebhookPayload } from "../shared/korapay/types";
import { paymentQueue } from "./payment.queue";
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
            "Payment Queued for processing",
          );
        }
        return sendSuccess({ res, message: "Webhook received", data: {} });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
}
export default new PaymentController();
