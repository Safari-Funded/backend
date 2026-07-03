import { Request, Response } from "express";
import {
  ApplicationError,
  sendError,
  sendSuccess,
  useAsyncHandler,
} from "../../handlers";
import z from "zod";
import korapayService from "../shared/korapay/korapay.service";
import { PaymentMethod } from "../payment/models";
import { ACCOUNT_SIZES } from "../challenge/constants";
import { UserRequest } from "../../middlewares";
import ChallengeType from "../challenge/models/challenge-types.model";
import httpStatus from "http-status";
import mongoose from "mongoose";
import Payment from "../payment/models/payment.model";
import Order from "./models/order.model";
import transactpayService from "../shared/transactpay/transactpay.service";
import { PAYMENT_GATEWAYS } from "../payment/constants";
import { ENV } from "../../config";
import matchtradeService from "../shared/matchtrade/matchtrade.service";
import userService from "../user/user.service";

class OrderController {
  getPaymentGateways = useAsyncHandler(async (req: Request, res: Response) => {
    try {
      const gateways = PAYMENT_GATEWAYS;

      return sendSuccess({
        res,
        message: "Exchange rate retrieved",
        data: gateways,
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });
  getExchangeRate = useAsyncHandler(async (req: Request, res: Response) => {
    try {
      const querySchema = z.object({
        to_currency: z.string().min(1),
        amount: z.coerce.number().positive(),
      });

      const { to_currency, amount } = querySchema.parse(req.query);

      const result = await korapayService.getExchangeRate({
        to_currency: to_currency.toUpperCase(),
        amount,
      });

      return sendSuccess({
        res,
        message: "Exchange rate retrieved",
        data: {
          from_currency: result.from_currency,
          from_amount: result.from_amount,
          to_currency: result.to_currency,
          to_amount: result.to_amount,
          exchange_rate: result.rate,
          timestamp: Date.now(),
        },
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });
  createNewOrder = useAsyncHandler(async (req: UserRequest, res: Response) => {
    const session = await mongoose.startSession();

    try {
      const schema = z.object({
        challenge_type: z.string().min(1),
        account_size: z.nativeEnum(ACCOUNT_SIZES),
        payment_method: z.nativeEnum(PaymentMethod),
        currency: z.string().min(1),
        discount_code: z.string().min(1).optional(),
      });

      const body = schema.parse(req.body);
      const user = req.user!;
      const currency = body.currency.toUpperCase();

      const gateway = PAYMENT_GATEWAYS.find(
        (g) => g.id === body.payment_method,
      );

      if (!gateway) {
        throw new ApplicationError(
          "Invalid payment gateway",
          httpStatus.BAD_REQUEST,
        );
      }

      if (!gateway.supported_currencies.includes(currency)) {
        throw new ApplicationError(
          `Currency ${currency} not supported by ${gateway.label}`,
          httpStatus.BAD_REQUEST,
        );
      }
      if (!user.mtr_ref) {
        const mtr = await matchtradeService.createAndReturnAccountUuid(user);
        await userService.updateUser(
          {
            _id: user._id,
          },
          {
            mtr_ref: mtr.uuid,
          },
        );
      }

      const result = await session.withTransaction(async () => {
        const challenge = await ChallengeType.findById(
          body.challenge_type,
        ).session(session);

        if (!challenge) {
          throw new ApplicationError(
            "Challenge not found",
            httpStatus.NOT_FOUND,
          );
        }

        const priceConfig = challenge.price_config.find(
          (p) => p.account_size === body.account_size,
        );

        if (!priceConfig) {
          throw new ApplicationError(
            "Invalid account size for selected challenge",
            httpStatus.BAD_REQUEST,
          );
        }

        const fee = priceConfig.fee;

        const exchange =
          currency === "USD"
            ? {
                from_currency: "USD",
                to_currency: "USD",
                from_amount: fee,
                to_amount: fee,
                rate: 1,
              }
            : await korapayService.getExchangeRate({
                to_currency: currency,
                amount: fee,
              });

        const payment = await Payment.create(
          [
            {
              user: user._id,
              original_amount: exchange.to_amount,
              original_amount_usd: fee,
              amount: exchange.to_amount,
              amount_usd: currency === "USD" ? fee : exchange.from_amount,
              exchange_rate: exchange.rate ?? 1,
              currency,
              amount_discount: 0,
              discount_code: body.discount_code,
              payment_method: body.payment_method,
            },
          ],
          { session },
        );

        const order = await Order.create(
          [
            {
              user: user._id,
              challenge_type: challenge._id,
              payment: payment[0]._id,
              group: challenge.group,
              account_size: body.account_size,
              current_phase: challenge.phases[0]?.phase,
              metadata: {
                challenge_name: challenge.name,
                fee,
                currency,
              },
            },
          ],
          { session },
        );

        return { order: order[0], payment: payment[0] };
      });

      const callbackUrl = `${ENV.FRONTEND_URL}/payment/purchase-callback/${result.order._id.toString()}_${body.payment_method}`;

      let paymentData: any;

      if (body.payment_method === PaymentMethod.TRANSACTPAY) {
        paymentData = await transactpayService.createPayment({
          customer: {
            firstname: user.first_name,
            lastname: user.last_name,
            mobile: user.phone_number,
            country: String(user.country),
            email: user.email,
          },
          order: {
            amount: result.payment.amount,
            reference: result.order._id.toString(),
            description: "Challenge Purchase",
            currency,
          },
          payment: {
            RedirectUrl: callbackUrl,
          },
        });
      }

      if (body.payment_method === PaymentMethod.KORAPAY) {
        paymentData = await korapayService.initKoraCheckout({
          user,
          reference: result.order._id.toString(),
          amount: result.payment.amount,
          currency,
          callback_url: callbackUrl,
          email: user.email,
        });
      }

      return sendSuccess({
        res,
        message: "Order created successfully",
        data: {
          checkout_url: paymentData,
        },
      });
    } catch (error) {
      return sendError({ res, error });
    } finally {
      session.endSession();
    }
  });
}
export default new OrderController();
