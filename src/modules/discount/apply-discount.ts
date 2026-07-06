import httpStatus from "http-status";
import { Types } from "mongoose";

import Discount, {
  DiscountStatus,
  DiscountType,
} from "./models/discount.model";
import { ApplicationError } from "../../handlers";
import { AccountSizes } from "../challenge/constants";

type ApplyDiscountParams = {
  code: string;
  challengeTypeIds: string[];
  accountSize: AccountSizes;
  originalAmount: number;
};

type ApplyDiscountResult = {
  original_amount: number;
  discount_amount: number;
  final_amount: number;
  discount?: {
    _id: Types.ObjectId;
    code: string;
    type: DiscountType;
    value: number;
  };
};

const applyDiscountToOrder = async ({
  code,
  challengeTypeIds,
  accountSize,
  originalAmount,
}: ApplyDiscountParams): Promise<ApplyDiscountResult> => {
  const discount = await Discount.findOne({
    code: code.toUpperCase(),
    status: DiscountStatus.ACTIVE,
  });

  if (!discount) {
    throw new ApplicationError("Invalid discount code", httpStatus.BAD_REQUEST);
  }

  const now = new Date();

  if (discount.starts_at && discount.starts_at > now) {
    throw new ApplicationError(
      "Discount is not yet active",
      httpStatus.BAD_REQUEST,
    );
  }

  if (discount.expires_at && discount.expires_at < now) {
    throw new ApplicationError("Discount has expired", httpStatus.BAD_REQUEST);
  }

  if (discount.usage_limit && discount.redeemed_count >= discount.usage_limit) {
    throw new ApplicationError(
      "Discount usage limit reached",
      httpStatus.BAD_REQUEST,
    );
  }

  if (
    discount.minimum_order_amount &&
    originalAmount < discount.minimum_order_amount
  ) {
    throw new ApplicationError(
      `Minimum order amount is ${discount.minimum_order_amount}`,
      httpStatus.BAD_REQUEST,
    );
  }

  if (discount.account_sizes?.length) {
    const allowedSizes = new Set(discount.account_sizes);

    if (!allowedSizes.has(accountSize)) {
      throw new ApplicationError(
        "Discount not applicable to selected account size",
        httpStatus.BAD_REQUEST,
      );
    }
  }

  if (discount.challenge_types?.length) {
    const allowedChallenges = new Set(
      discount.challenge_types.map((id) => id.toString()),
    );

    const isValid = challengeTypeIds.some((id) =>
      allowedChallenges.has(id.toString()),
    );

    if (!isValid) {
      throw new ApplicationError(
        "Discount not applicable to selected challenge type",
        httpStatus.BAD_REQUEST,
      );
    }
  }

  const safeOriginal = Math.max(0, Number(originalAmount.toFixed(2)));

  let discountAmount = 0;

  if (discount.type === DiscountType.PERCENTAGE) {
    discountAmount = (safeOriginal * discount.value) / 100;

    if (discount.max_discount_amount != null) {
      discountAmount = Math.min(discountAmount, discount.max_discount_amount);
    }
  }

  if (discount.type === DiscountType.FIXED) {
    discountAmount = discount.value;
  }

  discountAmount = Math.min(discountAmount, safeOriginal);

  const finalAmount = Math.max(0, safeOriginal - discountAmount);

  return {
    original_amount: safeOriginal,
    discount_amount: discountAmount,
    final_amount: finalAmount,
    discount: {
      _id: discount._id,
      code: discount.code,
      type: discount.type,
      value: discount.value,
    },
  };
};

export default applyDiscountToOrder;
