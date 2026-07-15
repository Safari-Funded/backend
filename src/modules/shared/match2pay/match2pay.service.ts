import axios, { AxiosInstance } from "axios";
import { ENV } from "../../../config";
import crypto from "crypto";
import {
  ApplicationError,
  ThrowAxiosError,
  useProxyRequest,
} from "../../../handlers";
import {
  ICreateM2PDeposit,
  IM2PCheckoutResult,
  M2PCurrencies,
  M2PGateways,
  M2PStatus,
} from "./types";
import { IUser } from "../../user/models";
export class Match2PayService {
  constructor() {}
  private getPaymentGatewayName(currency: M2PCurrencies | string) {
    switch (currency) {
      case M2PCurrencies.BTC:
        return M2PGateways.BTC;
      case M2PCurrencies.ETH:
        return M2PGateways.ETH;
      case M2PCurrencies.USX:
        return M2PGateways.USX;
      case M2PCurrencies.UST:
        return M2PGateways.UST;
      case M2PCurrencies.UCC:
        return M2PGateways.UCC;
      case M2PCurrencies.BNB:
        return M2PGateways.BNB;
      default:
        throw new ApplicationError(
          `Invalid payment currency: ${currency}`,
          400,
        );
    }
  }
  private generateSignature(data: Record<string, any>): string {
    const apiSecret = ENV.MATCH2PAY_API_SECRET;

    const formatValue = (value: any, key?: string): string => {
      if (value === null || value === undefined) {
        return "";
      }

      // if (typeof value === "number") {
      //   return key === "amount" ? value.toFixed(8) : String(value);
      // }

      if (typeof value === "object") {
        return `{${Object.entries(value)
          .map(([childKey, childValue]) => {
            return `${childKey}=${formatValue(childValue, childKey)}`;
          })
          .join(", ")}}`;
      }

      return String(value);
    };

    const sortedKeys = Object.keys(data).sort();

    const plainText = sortedKeys
      .map((key) => formatValue(data[key], key))
      .join("");

    const signatureString = `${plainText}${apiSecret}`;

    return crypto.createHash("sha384").update(signatureString).digest("hex");
  }
  verifyCallbackSignature(
    headers: any,
    callbackData: {
      transactionAmount: number;
      transactionCurrency: string;
      status: string;
    },
  ): boolean {
    const { transactionAmount, transactionCurrency, status } = callbackData;

    if (status !== M2PStatus.DONE) {
      throw new ApplicationError(
        "Invalid status for signature validation",
        400,
      );
    }

    const formattedAmount = transactionAmount.toFixed(8);

    const stringToSign =
      `${formattedAmount}${transactionCurrency}${status}` +
      `${ENV.MATCH2PAY_API_TOKEN}${ENV.MATCH2PAY_API_SECRET}`;

    const expectedSignature = crypto
      .createHash("sha384")
      .update(stringToSign)
      .digest("hex")
      .toLowerCase();

    const receivedSignature = headers.signature;

    if (!receivedSignature) {
      throw new ApplicationError("Missing signature in callback headers", 400);
    }

    const isValid = receivedSignature === expectedSignature;
    if (!isValid) {
      throw new ApplicationError("Invalid callback signature", 400);
    }

    return true;
  }
  async createDepositRequest(payload: {
    callbackUrl: string;
    currency: string;
    paymentCurrency: string;
  }): Promise<Record<string, any>> {
    const timestamp = Math.floor(Date.now() / 1000);
    const requestData = {
      ...payload,
      apiToken: ENV.MATCH2PAY_API_TOKEN,
      timestamp,
    };
    const signature = await this.generateSignature(requestData);
    return {
      ...requestData,
      signature,
    };
  }
  public async initDepositRequest({
    data,
    user,
  }: {
    data: {
      amount: number;
      currency: string;
      successUrl: string;
      reference: string;
    };
    user: IUser;
  }): Promise<string> {
    try {
      const timestamp = Date.now();

      const gatewayName = this.getPaymentGatewayName(data.currency);

      const payload: ICreateM2PDeposit = {
        amount: data.amount,
        apiToken: ENV.MATCH2PAY_API_TOKEN,
        callbackUrl: `${ENV.BACKEND_URL}/${ENV.API_VERSION}/payment/webhook/m2p/${data.reference}`,
        currency: data.currency,
        balanceCurrency: data.currency,
        failureUrl: data.successUrl,
        paymentCurrency: data.currency,
        paymentGatewayName: gatewayName,
        paymentMethod: "CRYPTO_AGENT",
        successUrl: data.successUrl,
        timestamp,

        customer: {
          firstName: user.first_name,
          lastName: user.last_name,

          address: {
            address: "",
            city: "",
            country: String(user.country),
            zipCode: "",
            state: "",
          },

          contactInformation: {
            email: user.email,
            phoneNumber: user.phone_number,
          },

          locale: "en_US",
          dateOfBirth: "",
          tradingAccountLogin: "",
          tradingAccountUuid: "",
        },
      };

      const signature = this.generateSignature(payload);

      const response = await useProxyRequest<IM2PCheckoutResult>({
        url: "/payment/deposit",
        method: "POST",
        data: {
          ...payload,
          signature,
        },
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "Thunder Client (https://www.thunderclient.com)",
        },
        config: {
          baseURL: ENV.MATCH2PAY_API_URL,
        },
      });

      return response.data.checkoutUrl;
    } catch (error: any) {
      throw ThrowAxiosError(error, "Failed to init deposit");
    }
  }
}

export default new Match2PayService();
