import { ADMIN_PERMISSIONS } from "../constants";

export type PermissionGroupKey =
  | "client"
  | "payout"
  | "payment"
  | "order"
  | "audit"
  | "kyc"
  | "challenge"
  | "affiliate"
  | "staff"
  | "discount"
  | "settings";

export type PermissionAction =
  | "view"
  | "create"
  | "update"
  | "delete"
  | "manage";

export type AdminPermissionKey =
  | `${PermissionGroupKey}.${PermissionAction}`
  | "";

export interface PermissionDefinition {
  key: AdminPermissionKey;
  label: string;
}

export interface PermissionGroup {
  group: PermissionGroupKey;
  permissions: PermissionDefinition[];
}

export const ADMIN_PERMISSION_KEYS = ADMIN_PERMISSIONS.flatMap((group) =>
  group.permissions.map((permission) => permission.key),
) as [AdminPermissionKey, ...AdminPermissionKey[]];
