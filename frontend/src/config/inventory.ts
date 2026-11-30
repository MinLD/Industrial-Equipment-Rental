import type { AppLocale } from "../i18n/locales.ts";
import { pickLocaleText } from "../i18n/pure.ts";

export const EQUIPMENT_AVAILABILITY_DEBOUNCE_MS = 400;

export const CALENDAR_BLOCK_REASONS = [
  "Maintenance",
  "OwnerReserved",
  "Inspection",
  "Other",
] as const;

const CALENDAR_BLOCK_REASON_DEFINITIONS = [
  { value: "Maintenance", code: "1", vi: "Bảo trì", en: "Maintenance" },
  { value: "OwnerReserved", code: "2", vi: "Dùng nội bộ", en: "Internal use" },
  { value: "Inspection", code: "3", vi: "Kiểm định", en: "Inspection" },
  { value: "Other", code: "4", vi: "Khác", en: "Other" },
] as const;

export const CALENDAR_BLOCK_REASON_OPTIONS =
  CALENDAR_BLOCK_REASON_DEFINITIONS.map((item) => ({
    value: item.value,
    code: item.code,
    get label(): string {
      return pickLocaleText(item.vi, item.en);
    },
  }));

export function getCalendarBlockReasonOptions(
  locale?: AppLocale | string | null,
) {
  return CALENDAR_BLOCK_REASON_DEFINITIONS.map((item) => ({
    value: item.value,
    code: item.code,
    label: pickLocaleText(item.vi, item.en, locale),
  }));
}

export function getCalendarBlockReasonLabel(
  reason: string,
  locale?: AppLocale | string | null,
): string {
  const normalizedReason = reason.trim().toLowerCase();
  const match = CALENDAR_BLOCK_REASON_DEFINITIONS.find(
    (item) =>
      item.code === normalizedReason ||
      item.value.toLowerCase() === normalizedReason,
  );
  return match ? pickLocaleText(match.vi, match.en, locale) : reason;
}
