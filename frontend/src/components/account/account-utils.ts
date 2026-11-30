import { getIntlLocale, type AppLocale } from "@/i18n/locales";
import { pickLocaleText } from "@/i18n/pure";

export function getEmptyProfileLabel(locale?: AppLocale | string | null) {
  return pickLocaleText("Chưa cập nhật", "Not updated", locale);
}

export function displayProfileValue(
  value?: string | null,
  locale?: AppLocale | string | null,
) {
  return value?.trim() ? value : getEmptyProfileLabel(locale);
}

export function getUserInitials(name?: string) {
  const initials = name
    ?.split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return initials || "DP";
}

export function formatDisplayDate(
  value?: string,
  locale?: AppLocale | string | null,
) {
  if (!value) {
    return getEmptyProfileLabel(locale);
  }

  const [year, month, day] = value.split("-");

  if (year && month && day) {
    const parsedDate = new Date(Number(year), Number(month) - 1, Number(day));
    if (!Number.isNaN(parsedDate.getTime())) {
      return new Intl.DateTimeFormat(getIntlLocale(locale), {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(parsedDate);
    }
  }

  return value;
}

export function maskIdentityNumber(
  value?: string,
  locale?: AppLocale | string | null,
) {
  if (!value) {
    return getEmptyProfileLabel(locale);
  }

  if (value.length <= 4) {
    return value;
  }

  return `${value.slice(0, 3)}******${value.slice(-3)}`;
}

export function formatDate(
  value?: string | null,
  locale?: AppLocale | string | null,
) {
  if (!value) {
    return getEmptyProfileLabel(locale);
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat(getIntlLocale(locale), {
    dateStyle: "short",
  }).format(date);
}
