import mongoose, { ClientSession } from "mongoose";
import Order, { OrderStatus } from "../order/models/order.model";
import { ApplicationError } from "../../handlers";
import httpStatus from "http-status";
import { IPayment, IPaymentModel } from "./models";
import matchtradeService from "../shared/matchtrade/matchtrade.service";
import { IUser } from "../user/models";
import ChallengeAccount, {
  ChallengeAccountStatus,
} from "../challenge/models/challenge-account.model";
import { ChallengePhases } from "../challenge/types";
import Payment, { PaymentStatus } from "./models/payment.model";
import discountService from "../discount/discount.service";
import affiliateService from "../affiliate/affiliate.service";
import notificationService from "../notification/notification.service";
import { NotificationType } from "../notification/models";
import { formatCurrency } from "../../helpers";
import resendService from "../shared/resend/resend.service";

export class PaymentService {
  async processPaymentCharge(reference: string) {
    const session = await mongoose.startSession();

    try {
      const result = await session.withTransaction(async () => {
        const order = await Order.findOne({
          _id: reference,
          status: OrderStatus.PENDING,
        })
          .populate<{ payment: IPayment }>("payment")
          .populate<{ user: IUser }>("user")
          .session(session);

        if (!order) {
          throw new ApplicationError("Order not found", httpStatus.NOT_FOUND);
        }

        if (!order.payment) {
          throw new ApplicationError("Payment not found", httpStatus.NOT_FOUND);
        }

        const challengeId = matchtradeService.getChallengeId({
          challengeGroup: order.group,
          accountSize: order.account_size,
        });

        const enrolment = await matchtradeService.enrollForChallenge({
          challengeId,
          user: order.user,
          phaseStep: 1,
        });

        const [challengeAccount] = await ChallengeAccount.create(
          [
            {
              user: order.user._id,
              challenge_type: order.challenge_type,
              order: order._id,

              mtr_uuid: enrolment.id,
              login: enrolment.login,

              phase: ChallengePhases.PHASE_1,
              status: ChallengeAccountStatus.ACTIVE,

              days_traded: 0,

              starting_balance: order.account_size,
              balance: order.account_size,
              equity: order.account_size,

              end_of_day_balance_snapshot:
                enrolment.challengeDetails.endOfDayBalanceSnapshot,

              is_ready_for_evaluation: false,

              challenge_targets: {
                max_daily_loss:
                  enrolment.challengeDetails.challengeTargets.maxDailyLoss,
                max_loss: enrolment.challengeDetails.challengeTargets.maxLoss,
                profit_target:
                  enrolment.challengeDetails.challengeTargets.profitTarget,
                max_daily_loss_equity_level:
                  enrolment.challengeDetails.challengeTargets
                    .maxDailyLossEquityLevel,
                max_loss_equity_level:
                  enrolment.challengeDetails.challengeTargets
                    .maxLossEquityLevel,
                profit_target_equity_level:
                  enrolment.challengeDetails.challengeTargets
                    .profitTargetEquityLevel,
              },

              challenge_progress: {
                days_traded: 0,
                active_days: 0,

                profit: 0,

                max_daily_loss: {
                  current: 0,
                  target:
                    enrolment.challengeDetails.challengeTargets.maxDailyLoss,
                },

                max_loss: {
                  current: 0,
                  target: enrolment.challengeDetails.challengeTargets.maxLoss,
                },

                profit_target: {
                  current: 0,
                  target:
                    enrolment.challengeDetails.challengeTargets.profitTarget,
                },
              },
            },
          ],
          { session },
        );
        await Order.updateOne(
          { _id: order._id },
          {
            status: OrderStatus.PAID,
          },
          { session },
        );

        await Payment.updateOne(
          { _id: order.payment._id },
          {
            status: PaymentStatus.SUCCESS,
          },
          { session },
        );
        await affiliateService.assignAffiliateBenefits({
          userId: order.user._id.toString(),
          amount: order.payment.amount_usd,
          session,
        });
        if (order.payment.discount_code) {
          await discountService.incrementRedeemedCount(
            {
              code: order.payment.discount_code,
            },
            session,
          );
        }
        notificationService.recordNotification({
          user: order.user._id.toString(),
          type: NotificationType.ORDER,
          title: `Your order has been fulfilled`,
          message: `Your payment for order ${order._id.toString()} has been fulfilled`,
          meta: {
            order_id: order._id,
            payment_id: order.payment._id,
            amount_paid:
              order.payment.amount_usd > 0
                ? formatCurrency(order.payment.amount_usd)
                : "Giveaway",
          },
          broadcast: true,
        });
        resendService.sendEvent({
          event: "Program Purchased",
          email: order.user.email,
          payload: {
            account_size: challengeAccount.starting_balance,
            amount_paid: order.payment.amount_usd,
            paid_at: order.payment.created_at,
          },
        });
        return challengeAccount;
      });

      return result;
    } catch (error) {
      throw error;
    } finally {
      session.endSession();
    }
  }
}
export default new PaymentService();
