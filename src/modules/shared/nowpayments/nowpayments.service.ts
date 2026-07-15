import axios, { AxiosInstance } from "axios";
import { ENV } from "../../../config";
import { ICurrencyConversionRes } from "../openexchange/types";

export class NowPaymentService {
  private readonly api: AxiosInstance;

  private readonly baseCurrency = "USD";
  private readonly fallbackCurrency = "USD";

  constructor() {
    this.api = axios.create({
      baseURL: "https://api.nowpayments.io/v1",
      timeout: 30000,
      headers: {
        "x-api-key": ENV.NOWPAYMENTS_API_KEY,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
    });
  }

  private formatAmount = (value: number) =>
    value >= 1 ? Number(value.toFixed(2)) : Number(value.toFixed(6));

  private getPriceEstimate = async ({
    amount,
    currency,
  }: {
    amount: number;
    currency: string;
  }) => {
    const { data } = await this.api.get("/estimate", {
      params: {
        amount,
        currency_from: this.baseCurrency.toLowerCase(),
        currency_to: currency.toLowerCase(),
      },
    });

    if (!data?.estimated_amount) {
      throw new Error("Invalid NOWPayments estimate response");
    }

    return data as {
      currency_from: string;
      amount_from: string;
      currency_to: string;
      estimated_amount: string;
    };
  };

  convert = async ({
    to,
    amount = 1,
  }: {
    to: string;
    amount?: number;
  }): Promise<ICurrencyConversionRes> => {
    const toCurrency = to.toUpperCase();

    try {
      const estimate = await this.getPriceEstimate({
        amount,
        currency: toCurrency,
      });

      const convertedAmount = Number(estimate.estimated_amount);

      if (!convertedAmount) {
        throw new Error(`Exchange rate not found for ${toCurrency}`);
      }

      return {
        from_currency: this.baseCurrency,
        to_currency: estimate.currency_to.toUpperCase(),
        from_amount: amount,
        to_amount: this.formatAmount(convertedAmount),
        rate:
          convertedAmount >= 1
            ? Number((convertedAmount / amount).toFixed(2))
            : Number((convertedAmount / amount).toFixed(10)),
      };
    } catch (error) {
      return {
        from_currency: this.baseCurrency,
        to_currency: this.fallbackCurrency,
        from_amount: amount,
        to_amount: amount,
        rate: 1,
      };
    }
  };
}

export default new NowPaymentService();
