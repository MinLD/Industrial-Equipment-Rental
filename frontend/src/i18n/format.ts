import { getIntlLocale, type AppLocale } from "./locales.ts";
import { resolveRuntimeLocale } from "./pure.ts";

export function formatCurrencyVnd(
  amount: number,
  locale?: AppLocale | string | null,
): string {
  const intlLocale = getIntlLocale(resolveRuntimeLocale(locale));
  return new Intl.NumberFormat(intlLocale, {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatNumber(
  value: number,
  locale?: AppLocale | string | null,
  options?: Intl.NumberFormatOptions,
): string {
  const intlLocale = getIntlLocale(resolveRuntimeLocale(locale));
  return new Intl.NumberFormat(intlLocale, options).format(value);
}

export function formatDate(
  value: Date | string | number,
  locale?: AppLocale | string | null,
  options: Intl.DateTimeFormatOptions = {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  },
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const intlLocale = getIntlLocale(resolveRuntimeLocale(locale));
  return new Intl.DateTimeFormat(intlLocale, options).format(date);
}

export function formatDateTime(
  value: Date | string | number,
  locale?: AppLocale | string | null,
  options: Intl.DateTimeFormatOptions = {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  },
): string {
  return formatDate(value, locale, options);
}
