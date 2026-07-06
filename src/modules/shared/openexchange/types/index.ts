export interface CurrencyConversionResult {
  from: {
    currency: string;
    amount: number;
    symbol: string;
  };
  to: {
    currency: string;
    amount: number;
    symbol: string;
  };
  rate: number;
}

export interface ICurrencyConversionRes {
  from_currency: string;
  to_currency: string;
  from_amount: number;
  to_amount: number;
  rate: number;
}
