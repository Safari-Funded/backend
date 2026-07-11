import { PermissionGroup } from "../types/permission.types";

export const ADMIN_PERMISSIONS: PermissionGroup[] = [
  {
    group: "client",
    permissions: [
      { key: "client.view", label: "View Clients" },
      { key: "client.create", label: "Create Clients" },
      { key: "client.update", label: "Update Clients" },
      { key: "client.delete", label: "Delete Clients" },
      { key: "client.manage", label: "Manage Clients" },
    ],
  },
  {
    group: "payout",
    permissions: [
      { key: "payout.view", label: "View Payouts" },
      { key: "payout.create", label: "Create Payouts" },
      { key: "payout.update", label: "Update Payouts" },
      { key: "payout.delete", label: "Delete Payouts" },
      { key: "payout.manage", label: "Manage Payouts" },
    ],
  },
  {
    group: "payment",
    permissions: [
      { key: "payment.view", label: "View Payments" },
      { key: "payment.create", label: "Create Payments" },
      { key: "payment.update", label: "Update Payments" },
      { key: "payment.delete", label: "Delete Payments" },
      { key: "payment.manage", label: "Manage Payments" },
    ],
  },
  {
    group: "order",
    permissions: [
      { key: "order.view", label: "View Orders" },
      { key: "order.create", label: "Create Orders" },
      { key: "order.update", label: "Update Orders" },
      { key: "order.delete", label: "Delete Orders" },
      { key: "order.manage", label: "Manage Orders" },
    ],
  },
  {
    group: "audit",
    permissions: [
      { key: "audit.view", label: "View Audit Logs" },
      { key: "audit.create", label: "Create Audit Logs" },
      { key: "audit.update", label: "Update Audit Logs" },
      { key: "audit.delete", label: "Delete Audit Logs" },
      { key: "audit.manage", label: "Manage Audit Logs" },
    ],
  },
  {
    group: "kyc",
    permissions: [
      { key: "kyc.view", label: "View KYC" },
      { key: "kyc.create", label: "Create KYC" },
      { key: "kyc.update", label: "Update KYC" },
      { key: "kyc.delete", label: "Delete KYC" },
      { key: "kyc.manage", label: "Manage KYC" },
    ],
  },
  {
    group: "challenge",
    permissions: [
      { key: "challenge.view", label: "View Challenges" },
      { key: "challenge.create", label: "Create Challenges" },
      { key: "challenge.update", label: "Update Challenges" },
      { key: "challenge.delete", label: "Delete Challenges" },
      { key: "challenge.manage", label: "Manage Challenges" },
    ],
  },
  {
    group: "staff",
    permissions: [
      { key: "staff.view", label: "View Staff" },
      { key: "staff.create", label: "Create Staff" },
      { key: "staff.update", label: "Update Staff" },
      { key: "staff.delete", label: "Delete Staff" },
      { key: "staff.manage", label: "Manage Staff" },
    ],
  },
  {
    group: "discount",
    permissions: [
      { key: "discount.view", label: "View Discounts" },
      { key: "discount.create", label: "Create Discounts" },
      { key: "discount.update", label: "Update Discounts" },
      { key: "discount.delete", label: "Delete Discounts" },
      { key: "discount.manage", label: "Manage Discounts" },
    ],
  },
  {
    group: "settings",
    permissions: [
      { key: "settings.view", label: "View Settings" },
      { key: "settings.create", label: "Create Settings" },
      { key: "settings.update", label: "Update Settings" },
      { key: "settings.delete", label: "Delete Settings" },
      { key: "settings.manage", label: "Manage Settings" },
    ],
  },
  {
    group: "affiliate",
    permissions: [
      { key: "affiliate.view", label: "View Affiliate" },
      { key: "affiliate.create", label: "Create Affiliate" },
      { key: "affiliate.update", label: "Update Affiliate" },
      { key: "affiliate.delete", label: "Delete Affiliate" },
      { key: "affiliate.manage", label: "Manage Affiliate" },
    ],
  },
];
