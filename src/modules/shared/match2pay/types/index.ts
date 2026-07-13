export enum M2PCurrencies {
  BTC = "BTC",
  ETH = "ETH",
  USX = "USX",
  UCC = "UCC",
  UST = "UST",
  BNB = "BNB",
}

export enum M2PGateways {
  BTC = "BTC",
  ETH = "ETH",
  BNB = "BNB",
  USX = "USDT TRC20",
  UCC = "USDC ERC20",
  UST = "USDT ERC20",
}
export interface ICreateM2PDeposit {
  amount: number;
  apiToken: string;
  callbackUrl: string;
  currency: string;
  balanceCurrency?: string;
  failureUrl: string;
  paymentCurrency: string;
  paymentGatewayName?: string;
  paymentMethod: "CRYPTO_AGENT";
  successUrl: string;
  timestamp: number;
  signature?: string;

  customer: {
    firstName: string;
    lastName: string;

    address: {
      address: string;
      city: string;
      country: string;
      zipCode: string;
      state: string;
    };

    contactInformation: {
      email: string;
      phoneNumber: string;
    };

    locale?: string;
    dateOfBirth?: string;
    tradingAccountLogin?: string;
    tradingAccountUuid?: string;
  };
}

export enum M2PStatus {
  NEW = "NEW",
  PENDING = "PENDING",
  DECLINED = "DECLINED",
  DONE = "DONE",
}

export interface IM2PCheckoutResult {
  paymentId: string;
  status: M2PStatus;
  transactionAmount: number;
  netAmount: number;
  transactionCurrency: M2PCurrencies;
  processingFee: number;
  address: string;
  checkoutUrl: string;
  finalCurrency: string;
}
export interface IM2PCallbackResponse {
  depositAddress: string;
  cryptoTransactionInfo: any[];
  paymentId: string;
  status: M2PStatus;
  transactionAmount: number;
  netAmount: number;
  transactionCurrency: string;
  processingFee: number;
  finalAmount: number;
  finalCurrency: string;
  conversionRate: number;
}
