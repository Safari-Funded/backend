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
import { ENV } from "../../config";
import ChallengeType from "../challenge/models/challenge-types.model";
import exnessPoolService from "../shared/exness/exness-pool.service";
import emailService from "../email/email.service";
import { TradingCredentialsTemplate } from "../email/templates";
import { useLogger } from "../../handlers";

interface Provisioned {
  provider: "matchtrade" | "exness";
  mtr_uuid: string;
  login: number;
  exness_account: any;
  end_of_day_balance_snapshot: number;
  targets: {
    maxDailyLoss: number;
    maxLoss: number;
    profitTarget: number;
    maxDailyLossEquityLevel: number;
    maxLossEquityLevel: number;
    profitTargetEquityLevel: number;
  };
  credentials?: {
    login: number;
    server: string;
    password: string;
    investor_password: string | null;
  };
  challengeName?: string;
}

export class PaymentService {
  /** Exness: claim a pre-created account from the pool and derive targets from the challenge rules. */
  private async provisionExness(
    order: any,
    session: ClientSession,
  ): Promise<Provisioned> {
    const challenge = await ChallengeType.findById(order.challenge_type).session(
      session,
    );
    if (!challenge) {
      throw new ApplicationError("Challenge not found", httpStatus.NOT_FOUND);
    }
    const rules =
      challenge.phases.find((p) => p.phase === ChallengePhases.PHASE_1) ??
      challenge.phases[0];
    const size = order.account_size as number;
    const account = await exnessPoolService.assign({
      accountSize: size,
      userId: order.user._id,
      orderId: order._id,
      session,
    });
    const amt = (pct: number) => (size * pct) / 100;
    return {
      provider: "exness",
      mtr_uuid: `exness:${account.login}`,
      login: account.login,
      exness_account: account._id,
      end_of_day_balance_snapshot: size,
      targets: {
        maxDailyLoss: amt(rules.daily_drawdown),
        maxLoss: amt(rules.max_drawdown),
        profitTarget: amt(rules.profit_target),
        maxDailyLossEquityLevel: size - amt(rules.daily_drawdown),
        maxLossEquityLevel: size - amt(rules.max_drawdown),
        profitTargetEquityLevel: size + amt(rules.profit_target),
      },
      credentials: exnessPoolService.getCredentials(account),
      challengeName: challenge.name,
    };
  }

  private async provisionMatchtrade(order: any): Promise<Provisioned> {
    const challengeId = matchtradeService.getChallengeId({
      challengeGroup: order.group,
      accountSize: order.account_size,
    });
    const enrolment = await matchtradeService.enrollForChallenge({
      challengeId,
      user: order.user,
      phaseStep: 1,
    });
    return {
      provider: "matchtrade",
      mtr_uuid: enrolment.id,
      login: enrolment.login,
      exness_account: null,
      end_of_day_balance_snapshot:
        enrolment.challengeDetails.endOfDayBalanceSnapshot,
      targets: enrolment.challengeDetails.challengeTargets,
    };
  }

  async processPaymentCharge(reference: string) {
    const session = await mongoose.startSession();
    let provisioned: Provisioned | null = null;
    let buyer: IUser | null = null;
    let accountSizeLabel = "";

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

        const prov =
          ENV.ACCOUNT_PROVIDER === "exness"
            ? await this.provisionExness(order, session)
            : await this.provisionMatchtrade(order);
        provisioned = prov;
        buyer = order.user;
        accountSizeLabel = formatCurrency(order.account_size);

        const [challengeAccount] = await ChallengeAccount.create(
          [
            {
              user: order.user._id,
              challenge_type: order.challenge_type,
              order: order._id,

              mtr_uuid: prov.mtr_uuid,
              login: prov.login,
              provider: prov.provider,
              exness_account: prov.exness_account,
              day_start_equity: order.account_size,
              day_start_date: new Date().toISOString().slice(0, 10),

              phase: ChallengePhases.PHASE_1,
              status: ChallengeAccountStatus.ACTIVE,

              days_traded: 0,

              starting_balance: order.account_size,
              balance: order.account_size,
              equity: order.account_size,

              end_of_day_balance_snapshot: prov.end_of_day_balance_snapshot,

              is_ready_for_evaluation: false,

              challenge_targets: {
                max_daily_loss:
                  prov.targets.maxDailyLoss,
                max_loss: prov.targets.maxLoss,
                profit_target:
                  prov.targets.profitTarget,
                max_daily_loss_equity_level:
                  prov.targets
                    .maxDailyLossEquityLevel,
                max_loss_equity_level:
                  prov.targets
                    .maxLossEquityLevel,
                profit_target_equity_level:
                  prov.targets
                    .profitTargetEquityLevel,
              },

              challenge_progress: {
                days_traded: 0,
                active_days: 0,

                profit: 0,

                max_daily_loss: {
                  current: 0,
                  target:
                    prov.targets.maxDailyLoss,
                },

                max_loss: {
                  current: 0,
                  target: prov.targets.maxLoss,
                },

                profit_target: {
                  current: 0,
                  target:
                    prov.targets.profitTarget,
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

      // Fire-and-forget AFTER commit: a mail failure must never undo a paid order.
      const sent = provisioned as Provisioned | null;
      if (sent?.credentials && buyer) {
        try {
          await emailService.useEmailQueue({
            to: (buyer as IUser).email,
            subject: `Your ${accountSizeLabel} trading account login details`,
            html: TradingCredentialsTemplate({
              user: buyer as IUser,
              params: {
                ...sent.credentials,
                account_size: accountSizeLabel,
                challenge_name: sent.challengeName ?? "Challenge",
                platform_url: ENV.PLATFORM_LOGIN_URL,
              },
            }),
          });
        } catch (mailErr: any) {
          useLogger.error(
            { event: "credentials_email_failed", login: sent.credentials.login, error: mailErr?.message },
            "Could not queue credentials email",
          );
        }
      }

      return result;
    } catch (error) {
      throw error;
    } finally {
      session.endSession();
    }
  }
}
export default new PaymentService();
