import { ChallengeGroup } from "../../../challenge/types";

export const MatchTradeChallenges = {
  [ChallengeGroup.SAFARI_EVALUATION]: {
    THREE_K: "47b9b57e-56e7-4452-9036-d149352f9301",
    FIVE_K: "cba1d961-1381-4c67-8bec-71816748d746",
    TEN_K: "e420413a-bd5f-4201-b1de-6e6d9db1a347",
    TWENTY_FIVE_K: "e9878c92-f5a9-4bd6-8dc1-883505cd79ff",
  },
  [ChallengeGroup.SAFARI_LITE]: {
    FIVE_K: "c3dc3029-d37a-4f4d-8dd7-680ab570b3d1",
    TEN_K: "bfee3322-91ab-4321-88e3-8c2ffd013c3e",
    TWENTY_FIVE_K: "44388528-1bf4-471f-903e-30eeab61c546",
  },
} as const;

export const MatchTradeSystemUuid = "684e10f4-79e9-41aa-ab35-7de24e954206";
export const MatchTradeWithdrawalPaymentGatewayUuid =
  "d027f2ad-3cc4-4472-87c8-4e630d7d5029";
