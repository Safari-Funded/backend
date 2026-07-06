import axios, { AxiosInstance } from "axios";
import forge from "node-forge";
import { DOMParser } from "@xmldom/xmldom";
import { v4 as uuidv4 } from "uuid";
import httpStatus from "http-status";

import { ENV } from "../../../config";
import { ApplicationError } from "../../../handlers";
import { IKorapayApiRes, IKorapayCurrencyConversionRes } from "./types";
import { IUser } from "../../user/models";

export class KorapayService {
  private readonly api: AxiosInstance;

  constructor() {
    this.api = axios.create({
      baseURL: ENV.KORAPAY_API_URL,
      timeout: 30000,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${ENV.KORAPAY_SK}`,
      },
    });
  }

  async getExchangeRate({
    reference = `SF${Date.now()}`,
    from_currency = "USD",
    to_currency,
    amount,
  }: {
    reference?: string;
    amount: number;
    from_currency?: string;
    to_currency: string;
  }): Promise<IKorapayCurrencyConversionRes> {
    try {
      const res = await this.api.post<
        IKorapayApiRes<IKorapayCurrencyConversionRes>
      >("/conversions/rates", {
        reference,
        from_currency,
        to_currency,
        amount,
      });
      return res.data.data;
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        "Unable to get exchange rate";

      throw new ApplicationError(
        message,
        error?.response?.status || httpStatus.BAD_GATEWAY,
      );
    }
  }
  async initKoraCheckout(payload: {
    user: IUser;
    reference: string;
    amount: number;
    currency: string;
    callback_url: string;
    email: string;
  }): Promise<string> {
    try {
      const response = await this.api.post<
        IKorapayApiRes<{
          reference: string;
          checkout_url: string;
        }>
      >("/charges/initialize", {
        amount: payload.amount.toFixed(2),
        currency: payload.currency,
        redirect_url: payload.callback_url,
        reference: payload.reference,
        narration: "Safari Markets Checkout",
        notification_url: `${ENV.BACKEND_URL}/${ENV.API_VERSION}/payment/webhook/korapay`,
        customer: {
          email: payload.user.email,
          name: `${payload.user.first_name} ${payload.user.last_name}`,
        },
      });

      return response.data.data.checkout_url;
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        "Unable to Initialize Payment";

      throw new ApplicationError(
        message,
        error?.response?.status || httpStatus.BAD_GATEWAY,
      );
    }
  }
  async getTransactionStatus(ref: string): Promise<{
    ref: string;
    amount: number;
    currency: string;
    charged_amount: number;
    status: "success";
  }> {
    try {
      const res = await this.api.get(`/charges/${ref}`);
      const tx = res.data?.data;
      return {
        ref: tx.reference,
        amount: tx.amount,
        currency: tx.currency,
        charged_amount: tx.amount_paid,
        status: tx.status,
      };
    } catch (error) {
      throw error;
    }
  }
}

export default new KorapayService();
