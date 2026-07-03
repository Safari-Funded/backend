import { symbol } from "zod";
import { PaymentMethod } from "../models";

export const PAYMENT_GATEWAYS = [
  // {
  //   id: PaymentMethod.KORAPAY,
  //   label: "Korapay",
  //   logo: "https://res.cloudinary.com/og-assets/image/upload/v1783048903/safari-funded/korapay.png",
  //   is_active: true,
  //   supported_currencies: [
  //     {
  //       symbol: "₦",
  //       id: "NGN",
  //       label: "Nigerian Naira",
  //     },
  //   ],
  // },
  {
    id: PaymentMethod.TRANSACTPAY,
    label: "Transactpay",
    logo: "https://res.cloudinary.com/og-assets/image/upload/v1783048966/safari-funded/paymentgateway.14c63c11.png",
    is_active: true,
    supported_currencies: [
      {
        symbol: "₦",
        id: "NGN",
        label: "Nigerian Naira",
      },
    ],
  },
];
