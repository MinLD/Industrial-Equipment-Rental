import { getIntlLocale, type AppLocale } from "../i18n/locales.ts";
import { pickLocaleText, resolveRuntimeLocale } from "../i18n/pure.ts";

export function formatVietnameseNotificationTime(
  dateString: string,
  locale?: AppLocale | string | null,
): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const now = Date.now();
  const diffMs = now - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHours = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSec < 60) {
    return pickLocaleText("Vừa xong", "Just now", locale);
  }
  if (diffMin < 60) {
    return pickLocaleText(
      `${diffMin} phút trước`,
      `${diffMin} min ago`,
      locale,
    );
  }
  if (diffHours < 24) {
    return pickLocaleText(
      `${diffHours} giờ trước`,
      `${diffHours}h ago`,
      locale,
    );
  }
  if (diffDays < 7) {
    return pickLocaleText(
      `${diffDays} ngày trước`,
      `${diffDays}d ago`,
      locale,
    );
  }

  return new Intl.DateTimeFormat(getIntlLocale(resolveRuntimeLocale(locale)), {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

export const NOTIFICATION_CATEGORY_LABELS: Record<string, string> = {
  get ORDER() {
    return pickLocaleText("Đơn hàng", "Order");
  },
  get PAYMENT() {
    return pickLocaleText("Thanh toán", "Payment");
  },
  get HANDOVER() {
    return pickLocaleText("Bàn giao", "Handover");
  },
  get RETURN() {
    return pickLocaleText("Trả thiết bị", "Return");
  },
};

export const NOTIFICATION_SEVERITY_LABELS: Record<string, string> = {
  get INFO() {
    return pickLocaleText("Thông tin", "Info");
  },
  get SUCCESS() {
    return pickLocaleText("Thành công", "Success");
  },
  get WARNING() {
    return pickLocaleText("Cảnh báo", "Warning");
  },
  get ERROR() {
    return pickLocaleText("Lỗi", "Error");
  },
};
const GUID_PATTERN =
  /\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b/g;

export const NOTIFICATION_REASON_LABELS: Record<string, string> = {
  get RENTER_CANCELLED() {
    return pickLocaleText("Người thuê yêu cầu hủy", "Cancelled by renter");
  },
  get CUSTOMER_CANCELLED() {
    return pickLocaleText("Khách hàng yêu cầu hủy", "Cancelled by customer");
  },
  get PAYMENT_EXPIRED() {
    return pickLocaleText("Quá hạn thanh toán", "Payment expired");
  },
  get ORDER_EXPIRED() {
    return pickLocaleText("Đơn hàng đã hết hạn", "Order expired");
  },
  get SUPPLIER_REJECTED() {
    return pickLocaleText("Nhà cung cấp từ chối", "Rejected by supplier");
  },
  get SUPPLIER_TIMEOUT() {
    return pickLocaleText(
      "Nhà cung cấp quá hạn xác nhận",
      "Supplier confirmation timed out",
    );
  },
  get SYSTEM_CANCELLED() {
    return pickLocaleText("Hệ thống tự động hủy", "Automatically cancelled by system");
  },
  get ADMIN_CANCELLED() {
    return pickLocaleText("Quản trị viên hủy", "Cancelled by administrator");
  },
};

export function formatNotificationTitle(title?: string | null): string {
  if (!title) return "";
  return title.replace(GUID_PATTERN, (match) => `${match.slice(0, 8)}...`);
}

export function formatNotificationBody(body?: string | null): string {
  if (!body) return "";
  let text = body;

  // Clean unparsed backend template placeholders
  text = text
    .replace(/\s*trước\s*\{paymentDeadline:[^}]+\}/gi, "")
    .replace(/\{[a-zA-Z0-9_]+(?::[^}]+)?\}/g, "");

  // Remove redundant backend enum tags in parentheses like (PAYMENT_EXPIRED)
  text = text.replace(
    /\s*\((?:PAYMENT_EXPIRED|ORDER_EXPIRED|RENTER_CANCELLED|SUPPLIER_TIMEOUT)\)/gi,
    "",
  );

  // Translate reason enum codes into Vietnamese
  for (const [code, label] of Object.entries(NOTIFICATION_REASON_LABELS)) {
    text = text.replace(new RegExp(`\\b${code}\\b`, "g"), label);
  }

  // Shorten raw database GUIDs
  text = text.replace(GUID_PATTERN, (match) => `${match.slice(0, 8)}...`);

  return text.replace(/\s{2,}/g, " ").trim();
}
