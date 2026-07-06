export interface TransactPayPaymentRequest {
  customer: {
    firstname: string;
    lastname: string;
    mobile: string;
    country: string;
    email: string;
  };
  order: {
    amount: number;
    reference: string;
    description: string;
    currency: string;
  };
  payment: {
    RedirectUrl: string;
  };
}

export type TransactpayOrderStatus =
  | "Successful"
  | "Initiated"
  | "Pending"
  | "Failed";
export interface TransactPayPaymentResponse {
  isSuccess: boolean;
  message: string;
  redirectUrl: string;
  orderId: number;
}

export interface TransactPayOrderApiResponse {
  data: TransactPayOrderData;
  status: string;
  statusCode: string;
  message: string;
}
export interface TransactPayApiResponse<T> {
  data: T;
  status: string;
  statusCode: string;
  message: string;
}
export interface TransactpayPayoutRes {
  accountNumber: string;
  accountName: string;
  bankName: string;
  providerReference: string;
  amount: number;
  responseMessage: string;
  responseCode: string;
  clientReference: string;
  status: string;
}
export interface TransactPayOrderData {
  orderReference: string;
  paymentReference: string;
  productName: string;
  totalAmountCharged: number;
  orderAmount: number;
  statusId: number;
  status: "Successful" | "Initiated" | "Pending" | "Failed";
  paymentMethod: string;
  paymentResponseCode: string;
  paymentResponseMessage: string;
  narration: string;
  remarks: string;
  currencyId: number;
  currencyName: string;
  fee: number;
  feeRate: number;
  subsidiaryFee: number;
  customerFee: number;
  dateCreated: string;
  dateUpdated: string;
  datePaymentConfirmed: string | null;

  orderPayments: TransactPayOrderPayment[];
  customer: TransactPayCustomer;
  cardDetails: TransactPayCardDetail[];
  paymentLink: string | null;
}

export interface TransactPayOrderPayment {
  orderId: number;
  orderPaymentReference: string;
  paymentOptionId: number;
  paymentOption: string;
  statusId: number;
  status: string;
  responseCode: string;
  responseMessage: string;
  orderPaymentInstrument: string | null;
  remarks: string;
  dateCreated: string;
  dateUpdated: string;
}

export interface TransactPayCustomer {
  customerId: string;
  firstName: string;
  lastName: string;
  emailAddress: string;
  countryShortName: string;
  customerGroup: string;
  countryId: number;
  globalStatusId: number;
  globalStatus: string;
  mobileNumber: string;
  isBlacklisted: boolean;
  reasonBlacklisted: string | null;
  dateCreated: string;
  dateUpdated: string | null;
}

export interface TransactPayCardDetail {
  orderPaymentId: number;
  status: boolean;
  country: string;
  cardToken: string;
  cardExpiryMonth: string;
  cardExpiryYear: string;
  cardType: string;
  cardIssuer: string;
  cardFirstSixDigits: string;
  cardLastFourDigits: string;
  dateCreated: string;
  appEnvironmentId: number;
}

export interface TransactPayBankItem {
  name: string;
  bankCode: string;
  id: number;
}
export interface ITransactPayOrderPaymentResponse {
  orderReference: string;
  paymentReference: string;
  productName: string;
  totalAmountCharged: number;
  orderAmount: number;
  statusId: number;
  status: TransactpayOrderStatus;
  paymentMethod: string;
  paymentResponseCode: string;
  paymentResponseMessage: string;
  narration: string;
  remarks: string;
  currencyId: number;
  currencyName: string;
  fee: number;
  feeRate: number;
  subsidiaryFee: number;
  customerFee: number;
  dateCreated: string;
  dateUpdated: string;
  datePaymentConfirmed: string | null;
  orderPayments: ITransactPayOrderPayment[];
  customer: ITransactPayCustomer;
  cardDetails: ITransactPayCardDetail[];
  paymentLink: string | null;
  sourceAccountName: string;
  sourceAccountNumber: string | null;
}

export interface ITransactPayOrderPayment {
  orderId: number;
  orderPaymentReference: string;
  paymentOptionId: number;
  paymentOption: string;
  statusId: number;
  status: string;
  responseCode: string;
  responseMessage: string;
  orderPaymentInstrument: string | null;
  remarks: string;
  dateCreated: string;
  dateUpdated: string;
}

export interface ITransactPayCustomer {
  customerId: string;
  firstName: string;
  lastName: string;
  emailAddress: string;
  countryShortName: string;
  customerGroup: string;
  countryId: number;
  globalStatusId: number;
  globalStatus: string;
  mobileNumber: string;
  isBlacklisted: boolean;
  reasonBlacklisted: string | null;
  dateCreated: string;
  dateUpdated: string | null;
}

export interface ITransactPayCardDetail {
  orderPaymentId: number;
  status: boolean;
  country: string;
  cardToken: string;
  cardExpiryMonth: string;
  cardExpiryYear: string;
  cardType: string;
  cardIssuer: string;
  cardFirstSixDigits: string;
  cardLastFourDigits: string;
  dateCreated: string;
  appEnvironmentId: number;
}
