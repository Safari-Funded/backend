export const ACCOUNT_SIZES = {
  THREE_K: 3_000,
  FIVE_K: 5_000,
  TEN_K: 10_000,
  TWENTY_FIVE_K: 25_000,
} as const;

export type AccountSizes = (typeof ACCOUNT_SIZES)[keyof typeof ACCOUNT_SIZES];

export const AccountSizeMap = {
  [ACCOUNT_SIZES.THREE_K]: "THREE_K",
  [ACCOUNT_SIZES.FIVE_K]: "FIVE_K",
  [ACCOUNT_SIZES.TEN_K]: "TEN_K",
  [ACCOUNT_SIZES.TWENTY_FIVE_K]: "TWENTY_FIVE_K",
} as const;

export type AccountSizeKey = keyof typeof AccountSizeMap;
