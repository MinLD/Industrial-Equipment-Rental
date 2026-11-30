import type {
  SupplierDecisionAction,
  SupplierOrderDetail,
  SupplierRejectRequest,
} from "@/types/supplier-orders";
import { getIntlLocale, type AppLocale } from "../i18n/locales.ts";
import { pickLocaleText, resolveRuntimeLocale } from "../i18n/pure.ts";

export const SUPPLIER_ORDER_STATUS_LABELS: Record<string, string> = {
  get PENDING_PAYMENT() {
    return pickLocaleText("Chờ thanh toán", "Pending payment");
  },
  get PAID() {
    return pickLocaleText("Chờ xác nhận", "Pending confirmation");
  },
  get AWAITING_HANDOVER() {
    return pickLocaleText("Chờ bàn giao", "Awaiting handover");
  },
  get IN_RENTAL() {
    return pickLocaleText("Đang thuê", "In rental");
  },
  get PENDING_SETTLEMENT() {
    return pickLocaleText("Chờ quyết toán", "Pending settlement");
  },
  get COMPLETED() {
    return pickLocaleText("Hoàn tất", "Completed");
  },
  get REJECTED() {
    return pickLocaleText("Đã từ chối", "Rejected");
  },
  get EXPIRED() {
    return pickLocaleText("Hết hạn", "Expired");
  },
  get CANCELLED() {
    return pickLocaleText("Đã hủy", "Cancelled");
  },
};

export function isOrderPendingSupplierConfirmation(status?: string | null): boolean {
  return status === "PAID" || status === "PENDING_SUPPLIER_CONFIRMATION";
}

export function formatSupplierOrderDate(
  value: string | null | undefined,
  withTime = true,
  locale?: AppLocale | string | null,
) {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T00:00:00+07:00` : value);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat(getIntlLocale(resolveRuntimeLocale(locale)), {
    dateStyle: "short",
    ...(withTime ? { timeStyle: "short" as const } : {}),
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

export function getSupplierOrderDecisionState(
  order: SupplierOrderDetail,
  now: number,
  locale?: AppLocale | string | null,
) {
  const items = order.items ?? [];
  const deadlines = items.flatMap((item) => {
    if (!item.supplierConfirmationDeadline) return [];
    const timestamp = Date.parse(item.supplierConfirmationDeadline);
    return Number.isFinite(timestamp) ? [timestamp] : [];
  });
  const deadline = deadlines.length ? Math.min(...deadlines) : null;
  let reason: string | null = null;
  if (!isOrderPendingSupplierConfirmation(order.status)) {
    reason =
      order.status === "PENDING_PAYMENT"
        ? pickLocaleText(
            "Đơn đang chờ người thuê thanh toán.",
            "Order is awaiting renter payment.",
            locale,
          )
        : pickLocaleText(
            "Đơn thuê đã chuyển trạng thái, không còn chờ xác nhận.",
            "Rental order status has changed and is no longer awaiting confirmation.",
            locale,
          );
  } else if (!order.paidAt) {
    reason = pickLocaleText(
      "Chưa có xác nhận thanh toán của người thuê. Vui lòng tải lại đơn.",
      "Renter payment confirmation not found. Please reload the order.",
      locale,
    );
  } else if (!items.length || items.some((item) => !isOrderPendingSupplierConfirmation(item.status))) {
    reason = pickLocaleText(
      "Thông tin thiết bị đã thay đổi. Vui lòng tải lại đơn trước khi xác nhận.",
      "Equipment information has changed. Please reload the order before confirming.",
      locale,
    );
  } else if (deadline !== null && now >= deadline) {
    reason = pickLocaleText(
      "Đơn thuê đã hết hạn xác nhận. Vui lòng tải lại trạng thái.",
      "Confirmation deadline for this rental order has expired. Please reload the status.",
      locale,
    );
  }
  return { canDecide: reason === null, reason, deadline };
}

export type SupplierDecisionAttempt = { signature: string; key: string; storageKey: string };

export function getSupplierDecisionAttempt(
  userId: string,
  subOrderId: string,
  action: SupplierDecisionAction,
  request: SupplierRejectRequest | undefined,
  _previous?: SupplierDecisionAttempt | null,
): SupplierDecisionAttempt {
  const signature = JSON.stringify([userId, subOrderId, action, request ?? null]);
  const storageKey = `dprental:supplier-decision:${userId}:${subOrderId}:${action}`;
  try { sessionStorage.removeItem(storageKey); } catch {}
  return { signature, key: crypto.randomUUID(), storageKey };
}

export function clearSupplierDecisionAttempt(attempt: SupplierDecisionAttempt) {
  try { sessionStorage.removeItem(attempt.storageKey); } catch {}
}

export type SupplierEarningsBreakdown = {
  rentalAmount: number;
  platformFee: number;
  deductions: number;
  shippingEarned: number;
  netSupplierPayable: number;
  depositHold: number;
};

export function calculateSupplierEarnings(order: {
  totalRentalAmount?: number | null;
  totalDepositAmount?: number | null;
  deliveryFee?: number | null;
  returnFee?: number | null;
  delivery?: { method?: string | null } | null;
  items?: Array<{
    settlement?: {
      finalDeductionAmount?: number | null;
    } | null;
  }> | null;
}): SupplierEarningsBreakdown {
  const rentalAmount = order.totalRentalAmount ?? 0;
  const platformFee = Math.round(rentalAmount * 0.10);
  const deductions = order.items?.reduce(
    (sum, it) => sum + (it.settlement?.finalDeductionAmount ?? 0),
    0
  ) ?? 0;
  const isPickup = order.delivery?.method === "Pickup";
  const shippingEarned = !isPickup
    ? ((order.deliveryFee ?? 0) + (order.returnFee ?? 0))
    : 0;
  const netSupplierPayable = rentalAmount - platformFee + deductions + shippingEarned;
  const depositHold = order.totalDepositAmount ?? 0;

  return {
    rentalAmount,
    platformFee,
    deductions,
    shippingEarned,
    netSupplierPayable,
    depositHold,
  };
}
