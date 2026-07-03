import axios, { AxiosInstance } from "axios";
import forge from "node-forge";
import { DOMParser } from "@xmldom/xmldom";
import { v4 as uuidv4 } from "uuid";
import httpStatus from "http-status";

import { ENV } from "../../../config";
import { ApplicationError } from "../../../handlers";

import {
  TransactPayApiResponse,
  TransactPayBankItem,
  TransactPayOrderApiResponse,
  TransactPayPaymentRequest,
  TransactPayPaymentResponse,
  TransactpayPayoutRes,
} from "./types";

export class TransactpayService {
  private readonly api: AxiosInstance;

  constructor() {
    this.api = axios.create({
      baseURL: ENV.TRANSACTPAY_API_URL,
      timeout: 30000,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "api-key": ENV.TRANSACTPAY_PUBLIC_KEY,
      },
    });
  }

  private parseBigInteger = (b64: string) => {
    const decoded = forge.util.decode64(b64);

    return new forge.jsbn.BigInteger(
      forge.util.createBuffer(decoded).toHex(),
      16,
    );
  };

  private encryptPayload = (
    payload: Record<string, any>,
    rsaPublicKey: string,
  ) => {
    let rsaKeyValue = Buffer.from(rsaPublicKey, "base64").toString("utf-8");

    rsaKeyValue = rsaKeyValue.replace("4096!", "");

    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(rsaKeyValue, "text/xml");

    const modulus =
      xmlDoc.getElementsByTagName("Modulus")[0]?.textContent ?? "";

    const exponent =
      xmlDoc.getElementsByTagName("Exponent")[0]?.textContent ?? "";

    if (!modulus || !exponent) {
      throw new ApplicationError(
        "Invalid TransactPay encryption key",
        httpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    const publicKey = forge.pki.setRsaPublicKey(
      this.parseBigInteger(modulus),
      this.parseBigInteger(exponent),
    );

    const encrypted = publicKey.encrypt(
      forge.util.encodeUtf8(JSON.stringify(payload)),
    );

    return Buffer.from(encrypted, "binary").toString("base64");
  };

  async createPayment(
    payload: TransactPayPaymentRequest,
    requestId: string = uuidv4(),
  ): Promise<string> {
    try {
      const encryptedData = this.encryptPayload(
        payload,
        ENV.TRANSACTPAY_ENCRYPTION_KEY,
      );
      const { data } = await this.api.post<TransactPayPaymentResponse>(
        "/payment/create",
        {
          data: encryptedData,
        },
        {
          headers: {
            "x-request-id": requestId,
          },
        },
      );
      return data.redirectUrl;
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        "Unable to create payment";

      throw new ApplicationError(
        message,
        error?.response?.status || httpStatus.BAD_GATEWAY,
      );
    }
  }
  async verifyPayment(reference: string) {
    try {
      const { data } = await this.api.post<TransactPayOrderApiResponse>(
        "/payment/order/verify",
        {
          reference,
        },
      );
      return data.data;
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        "Unable to create payment";

      throw new ApplicationError(
        message,
        error?.response?.status || httpStatus.BAD_GATEWAY,
      );
    }
  }

  async getBanks(): Promise<TransactPayBankItem[]> {
    try {
      const res =
        await this.api.get<TransactPayApiResponse<TransactPayBankItem[]>>(
          "payment/banks",
        );
      return res.data.data;
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        "Unable to get banks";

      throw new ApplicationError(
        message,
        error?.response?.status || httpStatus.BAD_GATEWAY,
      );
    }
  }
  async verifyBankAccount(
    payload: {
      bankCode: string;
      accountNumber: string;
    },
    requestId: string = uuidv4(),
  ): Promise<{
    bankCode: string;
    accountNumber: string;
    accountName: string;
  }> {
    try {
      const encryptedData = this.encryptPayload(
        payload,
        ENV.TRANSACTPAY_ENCRYPTION_KEY,
      );
      const { data } = await this.api.post<{
        bankCode: string;
        accountNumber: string;
        accountName: string;
      }>(
        "/payout/name-enquiry",
        {
          data: encryptedData,
        },
        {
          headers: {
            "x-request-id": requestId,
          },
        },
      );
      return data;
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        "Unable to verify account details";

      throw new ApplicationError(
        message,
        error?.response?.status || httpStatus.BAD_GATEWAY,
      );
    }
  }
  async initiatePayout(
    payload: {
      clientReference: string;
      accountNumber: string;
      bankCode: string;
      amount: number;
      description: string;
      accountName: string;
    },
    requestId: string = uuidv4(),
  ) {
    try {
      const body = {
        payoutDetails: [
          {
            ...payload,
            creditCurrency: "NGN",
            debitCurrency: "NGN",
          },
        ],
      };
      const encryptedData = this.encryptPayload(
        body,
        ENV.TRANSACTPAY_ENCRYPTION_KEY,
      );
      const { data } = await this.api.post(
        "/payout/initiate",
        {
          data: encryptedData,
        },
        {
          headers: {
            "x-request-id": requestId,
          },
        },
      );
      return data;
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        "Unable to verify account details";

      throw new ApplicationError(
        message,
        error?.response?.status || httpStatus.BAD_GATEWAY,
      );
    }
  }
  async getPayoutStatus(ref: string): Promise<TransactpayPayoutRes> {
    try {
      const res = await this.api.get<
        TransactPayApiResponse<TransactpayPayoutRes>
      >(`/payout/requery?clientReference=${ref}`);
      return res.data.data;
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        "Unable to get payout status";

      throw new ApplicationError(
        message,
        error?.response?.status || httpStatus.BAD_GATEWAY,
      );
    }
  }
}

export default new TransactpayService();
