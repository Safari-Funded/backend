import axios, { AxiosInstance } from "axios";
import { ENV } from "../../../config";
import { CurrencyConversionResult, ICurrencyConversionRes } from "./types";

export class OpenExchangeRatesService {
  private readonly api: AxiosInstance;

  private readonly baseCurrency = "USD";
  private readonly fallbackCurrency = "USD";

  constructor() {
    this.api = axios.create({
      baseURL: "https://openexchangerates.org/api",
      timeout: 30000,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
    });
  }

  private fetchRates = async () => {
    const { data } = await this.api.get("/latest.json", {
      params: {
        app_id: ENV.OPEN_EXCHANGE_RATES_ID,
      },
    });

    if (!data?.rates) {
      throw new Error("Invalid exchange rate response");
    }

    return data as {
      base: string;
      rates: Record<string, number>;
    };
  };

  private formatAmount = (value: number) =>
    value >= 1 ? Number(value.toFixed(2)) : Number(value.toFixed(6));

  convert = async ({
    to,
    amount = 1,
  }: {
    to: string;
    amount?: number;
    symbol?: string;
  }): Promise<ICurrencyConversionRes> => {
    const { rates, base } = await this.fetchRates();

    const toCurrency = to.toUpperCase();
    const isSupported = Boolean(rates[toCurrency]);

    const finalCurrency = isSupported ? toCurrency : this.fallbackCurrency;

    const rate = finalCurrency === base ? 1 : rates[finalCurrency];

    if (!rate) {
      throw new Error(`Exchange rate not found for ${finalCurrency}`);
    }

    const convertedAmount = amount * rate;

    return {
      from_currency: this.baseCurrency,
      to_currency: finalCurrency,
      from_amount: amount,
      to_amount: this.formatAmount(convertedAmount),
      rate: Number(rate.toFixed(2)),
    };
  };
}

export default new OpenExchangeRatesService();
