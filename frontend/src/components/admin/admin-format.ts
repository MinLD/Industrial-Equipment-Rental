import { getIntlLocale, type AppLocale } from "@/i18n/locales";

export function formatAdminCurrency(
  amount: number | null | undefined,
  currency: string | null | undefined,
  locale?: AppLocale | string | null,
): string {
  if (amount == null || !Number.isFinite(amount)) return "—";

  const intlLocale = getIntlLocale(locale);
  if (currency) {
    try {
      return new Intl.NumberFormat(intlLocale, {
        style: "currency",
        currency,
        currencyDisplay: "code",
      }).format(amount);
    } catch {
      // Preserve non-ISO currency code fallback
    }
  }

  return `${new Intl.NumberFormat(intlLocale).format(amount)}${currency ? ` ${currency}` : ""}`;
}

export function formatAdminVnd(
  amount: number | null | undefined,
  locale?: AppLocale | string | null,
): string {
  const intlLocale = getIntlLocale(locale);
  if (amount == null || !Number.isFinite(amount)) {
    return `${new Intl.NumberFormat(intlLocale).format(0)} ₫`;
  }
  return `${new Intl.NumberFormat(intlLocale).format(amount)} ₫`;
}

export function formatAdminNumber(
  value: number | null | undefined,
  locale?: AppLocale | string | null,
): string {
  const intlLocale = getIntlLocale(locale);
  if (value == null || !Number.isFinite(value)) return "0";
  return new Intl.NumberFormat(intlLocale).format(value);
}

export function formatAdminDateTime(
  value: string | null | undefined,
  locale?: AppLocale | string | null,
  options?: {
    withTime?: boolean;
    dateStyle?: "short" | "medium";
    fallback?: string;
    useHoChiMinhTimeZone?: boolean;
  },
): string {
  const fallback = options?.fallback ?? "—";
  if (!value) return fallback;

  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = isDateOnly
    ? new Date(
        options?.useHoChiMinhTimeZone
          ? `${value}T00:00:00+07:00`
          : `${value}T00:00:00`,
      )
    : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return fallback;
  }

  const intlLocale = getIntlLocale(locale);
  const withTime = options?.withTime ?? true;
  const dateStyle = options?.dateStyle ?? "short";

  return new Intl.DateTimeFormat(intlLocale, {
    dateStyle,
    ...(withTime ? { timeStyle: "short" as const } : {}),
    ...(options?.useHoChiMinhTimeZone
      ? { timeZone: "Asia/Ho_Chi_Minh" }
      : {}),
  }).format(date);
}

export function formatAdminOrgDate(
  value: string | null | undefined,
  locale?: AppLocale | string | null,
  includeTime = true,
): string {
  if (!value) return "—";

  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00`)
    : new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  const intlLocale = getIntlLocale(locale);
  return new Intl.DateTimeFormat(intlLocale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(includeTime
      ? { hour: "2-digit" as const, minute: "2-digit" as const }
      : {}),
  }).format(date);
}
