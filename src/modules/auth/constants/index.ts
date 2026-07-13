import { IS_PROD } from "../../../config";

export const MAX_ACCESS_TOKEN_TIME = IS_PROD ? "20m" : "1h";
export const MAX_ACCESS_TOKEN_TIME_MS = IS_PROD
  ? 5 * 60 * 1000
  : 60 * 60 * 1000;
