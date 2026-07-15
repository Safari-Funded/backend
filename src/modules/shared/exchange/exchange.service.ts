import { ICurrencyConversionRes } from "../openexchange/types";
import nowpaymentsService from "../nowpayments/nowpayments.service";
import openexchangeService from "../openexchange/openexchange.service";

enum CurrencyType {
  FIAT = "FIAT",
  CRYPTO = "CRYPTO",
}

const CRYPTO_CURRENCY_MAP: Record<string, string> = {
  BTC: "btc",
  ETH: "eth",
  BNB: "bnb",
  USX: "usdt",
  UST: "usdt",
  UCC: "usdc",
};

export class ExchangeRateService {
  private readonly fiatCurrencies = new Set([
    "USD",
    "NGN",
    "GBP",
    "EUR",
    "CAD",
    "AUD",
    "JPY",
  ]);

  private getCurrencyType(currency: string): CurrencyType {
    const normalized = currency.toUpperCase();

    if (CRYPTO_CURRENCY_MAP[normalized]) {
      return CurrencyType.CRYPTO;
    }

    return CurrencyType.FIAT;
  }

  private normalizeCryptoCurrency(currency: string) {
    const normalized = currency.toUpperCase();

    const mapped = CRYPTO_CURRENCY_MAP[normalized];

    if (!mapped) {
      throw new Error(`Unsupported crypto currency: ${currency}`);
    }

    return mapped;
  }

  convert = async ({
    to,
    amount = 1,
  }: {
    to: string;
    amount?: number;
  }): Promise<ICurrencyConversionRes> => {
    const currency = to.toUpperCase();

    const type = this.getCurrencyType(currency);
    switch (type) {
      case CurrencyType.CRYPTO:
        return nowpaymentsService.convert({
          to: this.normalizeCryptoCurrency(currency),
          amount,
        });

      case CurrencyType.FIAT:
        return openexchangeService.convert({
          to: currency,
          amount,
        });

      default:
        throw new Error(`Unsupported currency conversion: ${currency}`);
    }
  };
}

export default new ExchangeRateService();
