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
import Payment, { IPayment } from "../payment/models/payment.model";
import Order, { OrderStatus } from "./models/order.model";
import transactpayService from "../shared/transactpay/transactpay.service";
import { PAYMENT_GATEWAYS } from "../payment/constants";
import { ENV } from "../../config";
import matchtradeService from "../shared/matchtrade/matchtrade.service";
import userService from "../user/user.service";
import applyDiscountToOrder from "../discount/apply-discount";
import { IUser } from "../user/models";
import paymentService from "../payment/payment.service";
import openexchangeService from "../shared/openexchange/openexchange.service";

class OrderController {
  getPaymentGateways = useAsyncHandler(async (req: Request, res: Response) => {
    try {
      const gateways = PAYMENT_GATEWAYS;

      return sendSuccess({
        res,
        message: "Gateways retrieved",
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

      const result = await openexchangeService.convert({
        to: to_currency.toUpperCase(),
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
  getOrderPricingPreview = useAsyncHandler(
    async (req: UserRequest, res: Response) => {
      try {
        const schema = z.object({
          challenge_type: z.string().min(1),
          account_size: z.nativeEnum(ACCOUNT_SIZES),
          currency: z.string().min(1),
          discount_code: z.string().min(1),
        });

        const body = schema.parse(req.body);
        const currency = body.currency.toUpperCase();

        const challenge = await ChallengeType.findById(body.challenge_type);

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

        const feeUsd = priceConfig.fee;

        const exchange =
          currency === "USD"
            ? {
                from_currency: "USD",
                to_currency: "USD",
                from_amount: feeUsd,
                to_amount: feeUsd,
                rate: 1,
              }
            : await openexchangeService.convert({
                to: currency,
                amount: feeUsd,
              });

        const originalAmount = exchange.to_amount;

        const discountResult = await applyDiscountToOrder({
          code: body.discount_code,
          challengeTypeIds: [challenge._id.toString()],
          accountSize: body.account_size,
          originalAmount: feeUsd,
        });

        const discountAmountInUsd = discountResult.discount_amount;
        const discountAmount =
          currency === "USD"
            ? discountAmountInUsd
            : discountAmountInUsd * (exchange.rate ?? 1);

        const finalAmount = originalAmount - discountAmount;

        return sendSuccess({
          res,
          message: "Order pricing preview generated",
          data: {
            challenge_type: challenge._id,
            account_size: body.account_size,
            currency,

            original_amount: originalAmount,
            discount_amount: discountAmount,
            final_amount: finalAmount,

            exchange_rate: exchange.rate ?? 1,

            discount: discountResult.discount
              ? {
                  _id: discountResult.discount._id,
                  code: discountResult.discount.code,
                }
              : null,
          },
        });
      } catch (error) {
        return sendError({ res, error });
      }
    },
  );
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

      if (!gateway.supported_currencies.some((item) => item.id === currency)) {
        throw new ApplicationError(
          `Currency ${currency} not supported by ${gateway.label}`,
          httpStatus.BAD_REQUEST,
        );
      }

      if (!user.mtr_ref) {
        const mtr = await matchtradeService.createAndReturnAccountUuid(user);
        await userService.updateUser({ _id: user._id }, { mtr_ref: mtr.uuid });
      }

      const challenge = await ChallengeType.findById(body.challenge_type);

      if (!challenge) {
        throw new ApplicationError("Challenge not found", httpStatus.NOT_FOUND);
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

      const feeUsd = priceConfig.fee;
      const baseExchange =
        currency === "USD"
          ? {
              from_currency: "USD",
              to_currency: "USD",
              from_amount: 1,
              to_amount: 1,
              rate: 1,
            }
          : await openexchangeService.convert({
              to: currency,
              amount: feeUsd,
            });

      const originalAmount = feeUsd * (baseExchange.rate ?? 1);

      let discountResult = null;

      if (body.discount_code) {
        discountResult = await applyDiscountToOrder({
          code: body.discount_code,
          challengeTypeIds: [challenge._id.toString()],
          accountSize: body.account_size,
          originalAmount: feeUsd,
        });
      }

      const finalUsdAmount = discountResult?.final_amount ?? feeUsd;
      const discountAmountUsd = discountResult?.discount_amount ?? 0;
      const isGiveaway = Math.max(finalUsdAmount, 0) === 0;
      const exchange =
        currency === "USD" || isGiveaway
          ? {
              from_currency: "USD",
              to_currency: "USD",
              from_amount: finalUsdAmount,
              to_amount: finalUsdAmount,
              rate: 1,
            }
          : await openexchangeService.convert({
              to: currency,
              amount: finalUsdAmount,
            });

      const result = await session.withTransaction(async () => {
        const payment = await Payment.create(
          [
            {
              user: user._id,

              original_amount: originalAmount,
              original_amount_usd: feeUsd,

              amount: isGiveaway ? 0 : exchange.to_amount,
              amount_usd: isGiveaway ? 0 : finalUsdAmount,

              exchange_rate: exchange.rate ?? 1,
              currency,

              amount_discount: discountAmountUsd,
              discount_code: body.discount_code,

              payment_method: isGiveaway
                ? PaymentMethod.GIVEAWAY
                : body.payment_method,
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
                fee: feeUsd,
                currency,
              },
            },
          ],
          { session },
        );

        return {
          order: order[0],
          payment: payment[0],
        };
      });

      const callbackUrl = `${ENV.FRONTEND_URL}/payment/purchase-callback/${result.order._id.toString()}`;

      let paymentData: any;
      if (isGiveaway) {
        paymentData = callbackUrl;
        await paymentService.processPaymentCharge(result.order._id.toString());
      }
      if (!isGiveaway && body.payment_method === PaymentMethod.TRANSACTPAY) {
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

      if (!isGiveaway && body.payment_method === PaymentMethod.KORAPAY) {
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
      await session.endSession();
    }
  });

  lookupOrder = useAsyncHandler(async (req: Request, res: Response) => {
    try {
      const { reference } = z
        .object({
          reference: z.string().min(1),
        })
        .parse(req.query);

      let order = await Order.findById(reference).populate<{
        payment: IPayment;
      }>("payment");

      if (!order) {
        throw new ApplicationError("Order not found", httpStatus.NOT_FOUND);
      }

      if (order.status === OrderStatus.PENDING) {
        const orderId = order._id.toString();

        let isSuccess = false;

        if (order.payment.payment_method === PaymentMethod.TRANSACTPAY) {
          const result = await transactpayService.verifyPayment(orderId);
          isSuccess = result.status === "Successful";
        }

        if (order.payment.payment_method === PaymentMethod.KORAPAY) {
          const result = await korapayService.getTransactionStatus(orderId);
          console.log({ result });
          isSuccess = result.status === "success";
        }

        if (isSuccess) {
          await paymentService.processPaymentCharge(orderId);

          order = await Order.findById(reference).populate<{
            payment: IPayment;
          }>("payment");

          if (!order) {
            throw new ApplicationError("Order not found", httpStatus.NOT_FOUND);
          }
        }
      }

      return sendSuccess({
        res,
        message: "Order status retrieved",
        data: order,
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });
}
export default new OrderController();
