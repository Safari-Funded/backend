export interface IKorapayApiRes<T> {
  status: boolean;
  message: string;
  data: T;
}
export interface IKorapayCurrencyConversionRes {
  from_currency: string;
  to_currency: string;
  from_amount: number;
  to_amount: number;
  rate: number;
  reference: string;
  expiry_in_seconds: number;
  expiry_date: string;
}

export type KorapayCheckoutEvent = "charge.success";
export type KorapayCheckoutStatus = "success";

export interface IKorapayCheckoutWebhookPayload {
  event: KorapayCheckoutEvent;
  data: {
    reference: string;
    payment_reference: string;
    currency: string;
    amount: number;
    fee: number;
    payment_method: string;
    status: KorapayCheckoutStatus;
  };
}
