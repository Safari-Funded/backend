import { ClientSession, QueryFilter, Types, UpdateQuery } from "mongoose";
import httpStatus from "http-status";

import Affiliate, {
  IAffiliate,
  AffiliateStatus,
} from "./models/affiliate.model";
import {
  ApplicationError,
  PaginationOptions,
  PaginatedResult,
  usePaginate,
} from "../../handlers";
import User from "../user/models/user.model";
import { ENV } from "../../config";
import { IAffiliatePayout } from "./models";
import AffiliatePayout, {
  AffiliatePayoutStatus,
} from "./models/affiliate-payout.model";
import { PaymentStatus } from "../payment/models";
import Payment from "../payment/models/payment.model";
import { IAffiliateMetrics } from "./types";

export class AffiliateService {
  async generateAffiliateCode(length = 8, maxRetries = 5): Promise<string> {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const createCode = () => {
      let code = "";
      for (let i = 0; i < length; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
      }

      return code;
    };

    for (let i = 0; i < maxRetries; i++) {
      const code = createCode();
      const exists = await Affiliate.findOne({ code });
      if (!exists) return code;
    }

    throw new Error("Failed to generate unique affiliate code");
  }
  async createAffiliate(
    payload: Partial<IAffiliate>,
    session?: ClientSession,
  ): Promise<IAffiliate> {
    try {
      const code = payload.code
        ? payload.code.toUpperCase()
        : await this.generateAffiliateCode();

      const affiliate = await Affiliate.create(
        [
          {
            ...payload,
            code,
          },
        ],
        { session },
      );

      return affiliate[0];
    } catch (error: any) {
      throw new Error(error?.message || "Failed to create affiliate.");
    }
  }

  async changeAffiliateCode(params: {
    affiliateId: string;
    userId: string;
    newCode: string;
  }) {
    const code = params.newCode.trim().toUpperCase();

    const affiliate = await Affiliate.findOne({
      _id: params.affiliateId,
      user: params.userId,
    });

    if (!affiliate) {
      throw new ApplicationError("Affiliate not found", httpStatus.NOT_FOUND);
    }

    const exists = await Affiliate.findOne({
      code,
      _id: { $ne: params.affiliateId },
    });

    if (exists) {
      throw new ApplicationError(
        "Affiliate code already in use",
        httpStatus.CONFLICT,
      );
    }

    affiliate.code = code;
    await affiliate.save();

    return affiliate;
  }

  async getAffiliate(filter: QueryFilter<IAffiliate>) {
    return Affiliate.findOne(filter).populate("user");
  }

  async updateAffiliate(
    filter: QueryFilter<IAffiliate>,
    update: UpdateQuery<IAffiliate>,
    session?: ClientSession,
  ): Promise<IAffiliate> {
    const affiliate = await Affiliate.findOneAndUpdate(filter, update, {
      returnDocument: "after",
      session,
    });

    if (!affiliate) {
      throw new ApplicationError("Affiliate not found", httpStatus.NOT_FOUND);
    }

    return affiliate;
  }

  async incrementBalance(
    affiliateId: string,
    amount: number,
    session?: ClientSession,
  ): Promise<IAffiliate | null> {
    try {
      if (amount === 0) return null;

      return await Affiliate.findByIdAndUpdate(
        affiliateId,
        {
          $inc: { balance: amount },
        },
        {
          new: true,
          session,
        },
      );
    } catch {
      return null;
    }
  }

  async updateStatus(
    affiliateId: string,
    status: AffiliateStatus,
    session?: ClientSession,
  ): Promise<IAffiliate> {
    const affiliate = await Affiliate.findByIdAndUpdate(
      affiliateId,
      { status },
      { new: true, session },
    );

    if (!affiliate) {
      throw new ApplicationError("Affiliate not found", httpStatus.NOT_FOUND);
    }

    return affiliate;
  }

  async getAffiliates(
    filters: QueryFilter<IAffiliate>,
    options: PaginationOptions,
  ): Promise<PaginatedResult<any>> {
    try {
      const page = Math.max(1, Number(options.page ?? 1));
      const perPage = Math.max(1, Number(options.per_page ?? 10));

      const skip = (page - 1) * perPage;

      const [result] = await Affiliate.aggregate([
        {
          $match: filters,
        },
        {
          $lookup: {
            from: "users",
            localField: "user",
            foreignField: "_id",
            as: "user",
          },
        },
        {
          $unwind: {
            path: "$user",
            preserveNullAndEmptyArrays: true,
          },
        },

        {
          $lookup: {
            from: "users",
            let: {
              affiliateId: "$_id",
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $eq: ["$referred_by", "$$affiliateId"],
                  },
                },
              },
              {
                $count: "count",
              },
            ],
            as: "referrals",
          },
        },

        {
          $lookup: {
            from: "affiliatepayouts",
            let: {
              affiliateId: "$_id",
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      {
                        $eq: ["$affiliate", "$$affiliateId"],
                      },
                      {
                        $eq: ["$status", AffiliatePayoutStatus.COMPLETED],
                      },
                    ],
                  },
                },
              },
              {
                $group: {
                  _id: null,
                  total_paid_out: {
                    $sum: "$amount",
                  },
                },
              },
            ],
            as: "payouts",
          },
        },

        {
          $addFields: {
            total_referrals: {
              $ifNull: [
                {
                  $arrayElemAt: ["$referrals.count", 0],
                },
                0,
              ],
            },

            total_paid_out: {
              $ifNull: [
                {
                  $arrayElemAt: ["$payouts.total_paid_out", 0],
                },
                0,
              ],
            },
          },
        },

        {
          $project: {
            referrals: 0,
            payouts: 0,
          },
        },

        {
          $facet: {
            items: [
              {
                $sort: {
                  created_at: -1,
                },
              },
              {
                $skip: skip,
              },
              {
                $limit: perPage,
              },
            ],

            total: [
              {
                $count: "count",
              },
            ],
          },
        },
      ]);

      const total = result.total[0]?.count ?? 0;

      return {
        items: result.items,
        total,
        page,
        per_page: perPage,
        total_pages: Math.ceil(total / perPage),
        timestamp: new Date(),
      };
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;

      throw new Error(error?.message || "Failed to retrieve affiliates");
    }
  }
  async deleteAffiliate(
    filter: QueryFilter<IAffiliate>,
    session?: ClientSession,
  ): Promise<void> {
    const deleted = await Affiliate.findOneAndDelete(filter, { session });

    if (!deleted) {
      throw new ApplicationError("Affiliate not found", httpStatus.NOT_FOUND);
    }
  }

  async ensureAffiliate(
    userId: string,
    session?: ClientSession,
  ): Promise<IAffiliate> {
    let affiliate = await Affiliate.findOne({ user: userId });
    if (affiliate) return affiliate;
    return this.createAffiliate(
      {
        user: userId as any,
        balance: 0,
        status: AffiliateStatus.ACTIVE,
      },
      session,
    );
  }
  assignAffiliateBenefits = async ({
    userId,
    amount,
    session,
  }: {
    userId: string;
    amount: number;
    session?: ClientSession;
  }) => {
    try {
      if (!amount || amount <= 0) return;
      const user = await User.findById(userId)
        .select("referred_by")
        .session(session || null);
      if (!user?.referred_by) return;
      const affiliate = await Affiliate.findById(user.referred_by).session(
        session || null,
      );

      if (!affiliate) return;
      const commission = Number((amount * 0.1).toFixed(2));
      if (commission <= 0) return;
      await Affiliate.updateOne(
        { _id: affiliate._id },
        {
          $inc: { balance: commission },
        },

        { session },
      );

      return {
        affiliateId: affiliate._id,
        commission,
      };
    } catch (error) {
      console.error("assignAffiliateBenefits failed:", error);
      return null;
    }
  };
  buildAffiliateUrl = (code: string): string => {
    return `${ENV.FRONTEND_URL}/register?ref=${code}`;
  };

  async createAffiliatePayout(
    payload: Partial<IAffiliatePayout>,

    session?: ClientSession,
  ): Promise<IAffiliatePayout> {
    try {
      const payout = await AffiliatePayout.create([payload], {
        session,
      });

      return payout[0];
    } catch (error: any) {
      throw new Error(error?.message || "Failed to create affiliate payout.");
    }
  }

  async getAffiliatePayout(
    filter: QueryFilter<IAffiliatePayout>,
  ): Promise<IAffiliatePayout | null> {
    return AffiliatePayout.findOne(filter)
      .populate("user")
      .populate("affiliate")
      .populate("payout_account");
  }

  async getAffiliatePayouts(
    filters: QueryFilter<IAffiliatePayout>,

    options: PaginationOptions,
  ): Promise<PaginatedResult<IAffiliatePayout>> {
    try {
      return await usePaginate<IAffiliatePayout>({
        model: AffiliatePayout,

        filters,

        options: {
          ...options,

          populate: [
            {
              path: "user",
            },

            {
              path: "affiliate",
            },

            {
              path: "payout_account",
            },
          ],
        },
      });
    } catch (error: any) {
      if (error instanceof ApplicationError) throw error;

      throw new Error(error?.message || "An unexpected error occurred.");
    }
  }

  async updateAffiliatePayout(
    filter: QueryFilter<IAffiliatePayout>,

    update: UpdateQuery<IAffiliatePayout>,

    session?: ClientSession,
  ): Promise<IAffiliatePayout> {
    const payout = await AffiliatePayout.findOneAndUpdate(filter, update, {
      new: true,

      session,
    });

    if (!payout) {
      throw new ApplicationError(
        "Affiliate payout not found",

        httpStatus.NOT_FOUND,
      );
    }

    return payout;
  }

  async updateAffiliatePayoutStatus(
    payoutId: string,
    status: AffiliatePayoutStatus,
    session?: ClientSession,
  ): Promise<IAffiliatePayout> {
    const update: UpdateQuery<IAffiliatePayout> = {
      status,
    };
    if (status === AffiliatePayoutStatus.APPROVED) {
      update.approved_at = new Date();
    }
    if (
      status === AffiliatePayoutStatus.COMPLETED ||
      status === AffiliatePayoutStatus.FAILED
    ) {
      update.processed_at = new Date();
    }

    const payout = await AffiliatePayout.findByIdAndUpdate(payoutId, update, {
      new: true,
      session,
    });

    if (!payout) {
      throw new ApplicationError(
        "Affiliate payout not found",
        httpStatus.NOT_FOUND,
      );
    }

    return payout;
  }

  async deleteAffiliatePayout(
    filter: QueryFilter<IAffiliatePayout>,
    session?: ClientSession,
  ): Promise<void> {
    const deleted = await AffiliatePayout.findOneAndDelete(filter, {
      session,
    });

    if (!deleted) {
      throw new ApplicationError(
        "Affiliate payout not found",

        httpStatus.NOT_FOUND,
      );
    }
  }
  async getAffiliateMetrics({
    affiliateId,
    start_date,
    end_date,
  }: {
    affiliateId?: string;
    start_date?: Date;
    end_date?: Date;
  }): Promise<IAffiliateMetrics> {
    const affiliateFilter: Record<string, any> = {};

    if (affiliateId) {
      affiliateFilter.affiliate = new Types.ObjectId(affiliateId);
    }

    const dateFilter: Record<string, Date> = {};

    if (start_date) {
      dateFilter.$gte = start_date;
    }

    if (end_date) {
      dateFilter.$lte = end_date;
    }

    const payoutDateFilter = Object.keys(dateFilter).length
      ? {
          created_at: dateFilter,
        }
      : {};

    const referralFilter = affiliateId
      ? {
          referred_by: new Types.ObjectId(affiliateId),
        }
      : {
          referred_by: {
            $exists: true,
            $ne: null,
          },
        };

    const paymentUserMatch = affiliateId
      ? {
          "user.referred_by": new Types.ObjectId(affiliateId),
        }
      : {
          "user.referred_by": {
            $exists: true,
            $ne: null,
          },
        };

    const [totalEarned, pendingPayout, totalReferrals, totalSales] =
      await Promise.all([
        AffiliatePayout.aggregate([
          {
            $match: {
              ...affiliateFilter,
              ...payoutDateFilter,
              status: AffiliatePayoutStatus.COMPLETED,
            },
          },
          {
            $group: {
              _id: null,
              total: {
                $sum: "$amount",
              },
            },
          },
        ]),

        AffiliatePayout.aggregate([
          {
            $match: {
              ...affiliateFilter,
              ...payoutDateFilter,
              status: AffiliatePayoutStatus.PENDING,
            },
          },
          {
            $group: {
              _id: null,
              total: {
                $sum: "$amount",
              },
            },
          },
        ]),

        User.countDocuments(referralFilter),

        Payment.aggregate([
          {
            $match: {
              status: PaymentStatus.SUCCESS,
              ...(Object.keys(dateFilter).length
                ? {
                    created_at: dateFilter,
                  }
                : {}),
            },
          },
          {
            $lookup: {
              from: "users",
              localField: "user",
              foreignField: "_id",
              as: "user",
            },
          },
          {
            $unwind: "$user",
          },
          {
            $match: paymentUserMatch,
          },
          {
            $group: {
              _id: null,
              total: {
                $sum: "$amount_usd",
              },
            },
          },
        ]),
      ]);

    return {
      total_earned: totalEarned[0]?.total ?? 0,
      pending_payout: pendingPayout[0]?.total ?? 0,
      total_referrals: totalReferrals,
      total_sales: totalSales[0]?.total ?? 0,
      commission_rate: 10,
    };
  }
}

export default new AffiliateService();
