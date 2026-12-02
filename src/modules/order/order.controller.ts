import { Request, Response } from "express";
import {
  ApplicationError,
  exportQueue,
  paginationSchema,
  sendError,
  sendSuccess,
  useAsyncHandler,
  usePaginate,
} from "../../handlers";
import z from "zod";
import korapayService from "../shared/korapay/korapay.service";
import { PaymentMethod } from "../payment/models";
import { ACCOUNT_SIZES } from "../challenge/constants";
import { UserRequest } from "../../middlewares";
import ChallengeType from "../challenge/models/challenge-types.model";
import httpStatus from "http-status";
import mongoose from "mongoose";
import Payment, {
  IPayment,
  PaymentStatus,
} from "../payment/models/payment.model";
import Order, { IOrder, OrderStatus } from "./models/order.model";
import transactpayService from "../shared/transactpay/transactpay.service";
import { PAYMENT_GATEWAYS } from "../payment/constants";
import { ENV } from "../../config";
import matchtradeService from "../shared/matchtrade/matchtrade.service";
import userService from "../user/user.service";
import applyDiscountToOrder from "../discount/apply-discount";
import { IUser } from "../user/models";
import paymentService from "../payment/payment.service";
import openexchangeService from "../shared/openexchange/openexchange.service";
import {
  differenceInMilliseconds,
  endOfDay,
  endOfMonth,
  format,
  startOfDay,
  startOfMonth,
  subMilliseconds,
} from "date-fns";
import { ManagerRequest } from "../manager/manager.guard";
import { QueryFilter } from "mongoose";
import User from "../user/models/user.model";
import { formatCurrency, objectIdSchema } from "../../helpers";
import match2payService from "../shared/match2pay/match2pay.service";
import exchangeService from "../shared/exchange/exchange.service";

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

      const result = await exchangeService.convert({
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
            : await exchangeService.convert({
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
  pauseOrder = useAsyncHandler(async (req: UserRequest, res: Response) => {
    try {
      return sendError({
        res,
        error: new ApplicationError(
          "Something went wrong with your purchase, try again later.",
          httpStatus.INTERNAL_SERVER_ERROR,
        ),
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

      if (!gateway.supported_currencies.some((item) => item.id === currency)) {
        throw new ApplicationError(
          `Currency ${currency} not supported by ${gateway.label}`,
          httpStatus.BAD_REQUEST,
        );
      }

      if (ENV.ACCOUNT_PROVIDER === "matchtrade" && !user.mtr_ref) {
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
          : await exchangeService.convert({
              to: currency,
              amount: feeUsd,
            });

      const originalAmount = baseExchange.to_amount;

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
          : await exchangeService.convert({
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
      if (!isGiveaway && body.payment_method === PaymentMethod.MATCH2PAY) {
        paymentData = await match2payService.initDepositRequest({
          data: {
            amount: result.payment.amount,
            currency,
            successUrl: callbackUrl,
            reference: result.order._id.toString(),
          },
          user,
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
  getOrderSummary = useAsyncHandler(
    async (req: ManagerRequest, res: Response) => {
      try {
        const { start_date, end_date } = paginationSchema.parse(req.query);

        const now = new Date();

        const startDate = start_date
          ? startOfDay(new Date(start_date))
          : startOfMonth(now);

        const endDate = end_date
          ? endOfDay(new Date(end_date))
          : endOfMonth(now);

        const periodLength = differenceInMilliseconds(endDate, startDate);

        const previousStartDate = subMilliseconds(startDate, periodLength);

        const previousEndDate = subMilliseconds(endDate, periodLength);

        const [
          currentPending,
          previousPending,

          currentRevenue,
          previousRevenue,

          currentVerified,
          previousVerified,

          currentTotal,
          previousTotal,
        ] = await Promise.all([
          // Pending Orders
          Order.aggregate([
            {
              $match: {
                status: OrderStatus.PENDING,
                created_at: {
                  $gte: startDate,
                  $lte: endDate,
                },
              },
            },
            {
              $count: "count",
            },
          ]),

          Order.aggregate([
            {
              $match: {
                status: OrderStatus.PENDING,
                created_at: {
                  $gte: previousStartDate,
                  $lte: previousEndDate,
                },
              },
            },
            {
              $count: "count",
            },
          ]),

          // Revenue
          Payment.aggregate([
            {
              $match: {
                status: PaymentStatus.SUCCESS,
                created_at: {
                  $gte: startDate,
                  $lte: endDate,
                },
              },
            },
            {
              $group: {
                _id: null,
                count: {
                  $sum: 1,
                },
                value: {
                  $sum: "$amount_usd",
                },
              },
            },
          ]),

          Payment.aggregate([
            {
              $match: {
                status: PaymentStatus.SUCCESS,
                created_at: {
                  $gte: previousStartDate,
                  $lte: previousEndDate,
                },
              },
            },
            {
              $group: {
                _id: null,
                count: {
                  $sum: 1,
                },
                value: {
                  $sum: "$amount_usd",
                },
              },
            },
          ]),

          // Verified / Paid Orders
          Order.aggregate([
            {
              $match: {
                status: OrderStatus.PAID,
                created_at: {
                  $gte: startDate,
                  $lte: endDate,
                },
              },
            },
            {
              $count: "count",
            },
          ]),

          Order.aggregate([
            {
              $match: {
                status: OrderStatus.PAID,
                created_at: {
                  $gte: previousStartDate,
                  $lte: previousEndDate,
                },
              },
            },
            {
              $count: "count",
            },
          ]),

          // Total Orders
          Order.aggregate([
            {
              $match: {
                created_at: {
                  $gte: startDate,
                  $lte: endDate,
                },
              },
            },
            {
              $count: "count",
            },
          ]),

          Order.aggregate([
            {
              $match: {
                created_at: {
                  $gte: previousStartDate,
                  $lte: previousEndDate,
                },
              },
            },
            {
              $count: "count",
            },
          ]),
        ]);

        const calculateGrowth = (current: number, previous: number) => {
          if (previous === 0) {
            return current > 0 ? 100 : 0;
          }

          return Number((((current - previous) / previous) * 100).toFixed(2));
        };

        const pending = currentPending[0]?.count || 0;

        const previousPendingCount = previousPending[0]?.count || 0;

        const revenue = currentRevenue[0] || {
          count: 0,
          value: 0,
        };

        const previousRevenueData = previousRevenue[0] || {
          count: 0,
          value: 0,
        };

        const verified = currentVerified[0]?.count || 0;

        const previousVerifiedCount = previousVerified[0]?.count || 0;

        const total = currentTotal[0]?.count || 0;

        const previousTotalCount = previousTotal[0]?.count || 0;

        const conversionRate =
          total > 0 ? Number(((verified / total) * 100).toFixed(2)) : 0;

        const previousConversionRate =
          previousTotalCount > 0
            ? Number(
                ((previousVerifiedCount / previousTotalCount) * 100).toFixed(2),
              )
            : 0;

        return sendSuccess({
          res,
          message: "Order summary fetched successfully",
          data: {
            pending: {
              count: pending,
              value: pending,
              growth: calculateGrowth(pending, previousPendingCount),
            },

            revenue: {
              count: revenue.count,
              value: revenue.value,
              growth: calculateGrowth(revenue.value, previousRevenueData.value),
            },

            verified: {
              count: verified,
              value: verified,
              growth: calculateGrowth(verified, previousVerifiedCount),
            },

            conversion_rate: {
              count: conversionRate,
              value: conversionRate,
              growth: calculateGrowth(conversionRate, previousConversionRate),
            },
          },
        });
      } catch (error) {
        return sendError({
          res,
          error,
        });
      }
    },
  );
  getOrders = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    try {
      const querySchema = paginationSchema.extend({
        status: z.nativeEnum(OrderStatus).optional(),
      });

      const {
        user_id,
        status,
        start_date,
        end_date,
        search,
        is_export,
        ...options
      } = querySchema.parse(req.query);

      const filters: QueryFilter<IOrder> = {};

      if (user_id) {
        filters.user = user_id;
      }

      if (status) {
        filters.status = status;
      }

      if (start_date || end_date) {
        filters.created_at = {};

        if (start_date) {
          filters.created_at.$gte = startOfDay(new Date(start_date));
        }

        if (end_date) {
          filters.created_at.$lte = endOfDay(new Date(end_date));
        }
      }

      if (search) {
        const searchFilters: any[] = [
          {
            _id: mongoose.isValidObjectId(search) ? search : undefined,
          },
        ].filter(Boolean);

        const users = await User.find({
          $or: [
            {
              email: {
                $regex: search,
                $options: "i",
              },
            },
            {
              first_name: {
                $regex: search,
                $options: "i",
              },
            },
            {
              last_name: {
                $regex: search,
                $options: "i",
              },
            },
          ],
        }).select("_id");

        if (users.length > 0) {
          searchFilters.push({
            user: {
              $in: users.map((user) => user._id),
            },
          });
        }

        filters.$or = searchFilters;
      }

      if (is_export) {
        await exportQueue.add("Order", {
          email: req.manager!.email,
          subject: "Order Export",
          model: "Order",
          fileName: "Order",
          filter: filters,
          populate: [
            {
              path: "user",
            },
            {
              path: "payment",
            },
            {
              path: "challenge_type",
              select: "-phases -price_config",
            },
          ],
          columns: [
            {
              header: "Order ID",
              key: "_id",
            },
            {
              header: "First Name",
              key: "user.first_name",
            },
            {
              header: "Last Name",
              key: "user.last_name",
            },
            {
              header: "Email",
              key: "user.email",
            },
            {
              header: "Phone Number",
              key: "user.phone_number",
            },
            {
              header: "Challenge",
              key: "challenge_type.name",
            },
            {
              header: "Account Size",
              key: "account_size",
              formatter: (val) => formatCurrency(val),
            },
            {
              header: "Payment Method",
              key: "payment.payment_method",
            },
            {
              header: "Amount(USD)",
              key: "payment.amount_usd",
            },
            {
              header: "Amount(Local)",
              key: "payment.amount",
            },
            {
              header: "Currency",
              key: "payment.currency",
            },
            {
              header: "Status",
              key: "status",
            },
            {
              header: "Date",
              key: "created_at",
              formatter: (val) => format(new Date(val), "dd MMM yyyy"),
            },
          ],
        });

        return sendSuccess({
          res,
          message: "Export started successfully",
          data: {},
        });
      }

      const result = await usePaginate<IOrder>({
        model: Order,
        filters,
        options: {
          ...options,
          populate: [
            {
              path: "user",
            },
            {
              path: "payment",
            },
            {
              path: "challenge_type",
              select: "-phases -price_config",
            },
          ],
        },
      });

      return sendSuccess({
        res,
        message: "Orders fetched",
        data: result,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  getOrder = useAsyncHandler(async (req: ManagerRequest, res: Response) => {
    try {
      const { order_id } = z
        .object({
          order_id: objectIdSchema,
        })
        .parse(req.params);

      const order = await Order.findById(order_id)
        .populate({
          path: "user",
        })
        .populate({
          path: "payment",
        })
        .populate({
          path: "challenge_type",
          select: "-phases -price_config",
        });

      if (!order) {
        throw new ApplicationError("Order not found", httpStatus.NOT_FOUND);
      }

      return sendSuccess({
        res,
        message: "Order fetched successfully",
        data: order,
      });
    } catch (error) {
      return sendError({
        res,
        error,
      });
    }
  });
  verifyOrder = useAsyncHandler(async (req: Request, res: Response) => {
    try {
      const { order_id } = z
        .object({
          order_id: z.string().min(1),
        })
        .parse(req.params);

      let order = await Order.findById(order_id).populate<{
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
          isSuccess = result.status === "success";
        }

        if (isSuccess) {
          await paymentService.processPaymentCharge(orderId);

          order = await Order.findById(order_id).populate<{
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
