import { ORGANIZATION_STATUS } from "@/types/organization";
import { getIntlLocale, type AppLocale } from "../i18n/locales.ts";
import { pickLocaleText, resolveRuntimeLocale } from "../i18n/pure.ts";

export const ORGANIZATION_STATUS_OPTIONS = [
  {
    get label() {
      return pickLocaleText("Chờ duyệt", "Pending");
    },
    value: ORGANIZATION_STATUS.pending,
  },
  {
    get label() {
      return pickLocaleText("Hoạt động", "Active");
    },
    value: ORGANIZATION_STATUS.active,
  },
  {
    get label() {
      return pickLocaleText("Bị từ chối", "Rejected");
    },
    value: ORGANIZATION_STATUS.rejected,
  },
  {
    get label() {
      return pickLocaleText("Tạm khóa", "Suspended");
    },
    value: ORGANIZATION_STATUS.suspended,
  },
];

export function getOrganizationStatusLabel(
  status: number,
  locale?: AppLocale | string | null,
) {
  switch (status) {
    case ORGANIZATION_STATUS.pending:
      return pickLocaleText("Chờ duyệt", "Pending", locale);
    case ORGANIZATION_STATUS.active:
      return pickLocaleText("Hoạt động", "Active", locale);
    case ORGANIZATION_STATUS.rejected:
      return pickLocaleText("Bị từ chối", "Rejected", locale);
    case ORGANIZATION_STATUS.suspended:
      return pickLocaleText("Tạm khóa", "Suspended", locale);
    default:
      return pickLocaleText("Không xác định", "Unknown", locale);
  }
}

export function getOrganizationTypeLabel(
  type?: number,
  locale?: AppLocale | string | null,
) {
  switch (type) {
    case 0:
      return pickLocaleText("Nền tảng", "Platform", locale);
    case 1:
      return pickLocaleText("Nhà cung cấp", "Supplier", locale);
    case 2:
      return pickLocaleText("Bên thuê", "Renter", locale);
    default:
      return pickLocaleText("Không xác định", "Unknown", locale);
  }
}

export function formatOrganizationDate(
  value?: string | null,
  includeTime = true,
  locale?: AppLocale | string | null,
) {
  if (!value) return "—";

  // Parse date-only fields as local calendar dates to avoid timezone shifts.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00`)
    : new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(getIntlLocale(resolveRuntimeLocale(locale)), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(includeTime ? { hour: "2-digit" as const, minute: "2-digit" as const } : {}),
  }).format(date);
}

export function getOrganizationInitials(name?: string | null) {
  return name?.trim().split(/\s+/).slice(0, 2)
    .map((word) => word[0]?.toUpperCase()).join("") || "TC";
}

export function getOrganizationWebsiteUrl(value?: string | null) {
  if (!value) return null;

  try {
    const url = new URL(value);
    return ["http:", "https:", "ftp:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}
