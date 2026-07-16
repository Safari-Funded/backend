import { PaymentMethod } from "../models";

export const PAYMENT_GATEWAYS = [
  {
    id: PaymentMethod.KORAPAY,
    label: "Korapay",
    logo: "https://res.cloudinary.com/og-assets/image/upload/v1783048903/safari-funded/korapay.png",
    is_active: true,
    is_fiat: true,
    supported_currencies: [
      {
        symbol: "₦",
        id: "NGN",
        label: "Nigerian Naira",
      },
      {
        symbol: "GH₵",
        id: "GHS",
        label: "Ghanaian Cedi",
      },
      {
        symbol: "KSh",
        id: "KES",
        label: "Kenyan Shilling",
      },
      {
        symbol: "R",
        id: "ZAR",
        label: "South African Rand",
      },
      {
        symbol: "FCFA",
        id: "XAF",
        label: "Central African franc",
      },
      {
        symbol: "CFA",
        id: "XOF",
        label: "West African franc",
      },
      {
        symbol: "£E",
        id: "EGP",
        label: "Egyptian Pound",
      },
      {
        symbol: "TSh",
        id: "TZS",
        label: "Tanzanian Shilling",
      },
    ],
  },
  {
    id: PaymentMethod.TRANSACTPAY,
    label: "Transactpay",
    logo: "https://res.cloudinary.com/og-assets/image/upload/v1783048966/safari-funded/paymentgateway.14c63c11.png",
    is_active: true,
    is_fiat: true,
    supported_currencies: [
      {
        symbol: "₦",
        id: "NGN",
        label: "Nigerian Naira",
      },
    ],
  },
  {
    id: PaymentMethod.MATCH2PAY,
    label: "Match2Pay (crypto)",
    logo: "https://d24lr4zqs1tgqh.cloudfront.net/bc432689-b75f-4ff2-974c-f79b9dc8115b.png",
    is_active: true,
    is_fiat: false,
    supported_currencies: [
      {
        symbol: "BTC",
        id: "BTC",
        label: "Bitcoin",
      },
      {
        symbol: "ETH",
        id: "ETH",
        label: "Ethereum",
      },
      {
        symbol: "UST",
        id: "UST",
        label: "USDT ERC20",
      },
      {
        symbol: "UCC",
        id: "UCC",
        label: "USDC ERC20",
      },
      {
        symbol: "USX",
        id: "USX",
        label: "USDT TRC20",
      },
    ],
  },
];
