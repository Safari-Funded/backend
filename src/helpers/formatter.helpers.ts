import { DateTime } from "luxon";
import {
  format,
  parseISO,
  isValid,
  differenceInDays,
  formatDistanceToNow,
} from "date-fns";
export const toDateTime = (
  date: Date,
  zone: string = "Europe/London",
): DateTime => {
  return DateTime.fromJSDate(date, { zone });
};
export const toISOInZone = (
  date: Date,
  zone: string = "Europe/London",
): string => {
  return DateTime.fromJSDate(date, { zone }).toISO() || "";
};
export const safeParseDate = (value?: string): Date | undefined => {
  if (!value) return undefined;
  const parsed = parseISO(value.replace(/"/g, ""));
  return isValid(parsed) ? parsed : undefined;
};

export const formatDate = (
  date: Date,
  formatStr: string = "dd MMM yyyy",
): string => {
  return format(date, formatStr);
};
export const timeAgo = (date: Date): string => {
  return formatDistanceToNow(date, { addSuffix: true });
};

export const daysBetween = (a: Date, b: Date): number => {
  return differenceInDays(a, b);
};
export const formatToGmtPlus1 = (date: Date): DateTime => {
  const updated = DateTime.fromJSDate(date, { zone: "Europe/Berlin" });
  return updated;
};
export const formatCurrency = (
  amount: number,
  currency: string = "USD",
  locale: string = "en-UK",
): string => {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};

export const formatNumber = (
  amount: number,
  locale: string = "en-UK",
): string => {
  return new Intl.NumberFormat(locale).format(amount);
};
export const truncateText = (text: string, maxLength: number = 50) => {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength)}...`;
};

export const sanitizeString = (code: string) =>
  code.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();

export const humanizeText = (value: string): string => {
  return value.replace(/_/g, " ").trim();
};

export const parseDate = (val?: string) => {
  if (!val) return undefined;
  const date = new Date(val.replace(/"/g, ""));
  return isNaN(date.getTime()) ? undefined : date;
};
