import type { OrderPaymentSnapshot } from "@/types/checkout";
import type { AppLocale } from "../i18n/locales.ts";
import { pickLocaleText } from "../i18n/pure.ts";

type OrderInput = {
  orderId: string;
  orderCode?: string | null;
  status: string;
  paymentState: string;
  invoiceRef?: string | null;
  paymentDeadline: string;
  totalAmount: number;
  currency?: string | null;
  paidAt?: string | null;
  supplierConfirmationDeadline?: string | null;
  subOrders?: Array<{
    items?: Array<{
      supplierConfirmationDeadline?: string | null;
    }>;
  }> | null;
};

export function getOrderPaymentSnapshot(order: OrderPaymentSnapshot | OrderInput): OrderPaymentSnapshot {
  const o = order as OrderInput;
  const deadline =
    o.supplierConfirmationDeadline ??
    o.subOrders
      ?.flatMap((s) => s.items ?? [])
      .find((i) => Boolean(i?.supplierConfirmationDeadline))?.supplierConfirmationDeadline ??
    null;

  return {
    orderId: o.orderId,
    orderCode: o.orderCode ?? null,
    status: o.status,
    paymentState: o.paymentState,
    invoiceRef: o.invoiceRef ?? null,
    paymentDeadline: o.paymentDeadline,
    totalAmount: o.totalAmount,
    currency: o.currency ?? null,
    paidAt: o.paidAt ?? null,
    supplierConfirmationDeadline: deadline,
  };
}

export function normalizeOrderStatus(value: string | null | undefined) {
  return value?.toUpperCase().replaceAll("-", "_") ?? "";
}

export function getOrderPaymentProgress(orderStatus: string, orderPaymentState: string, invoiceStatus: string) {
  const status = normalizeOrderStatus(orderStatus);
  const isPaid = normalizeOrderStatus(invoiceStatus) === "PAID" || normalizeOrderStatus(orderPaymentState) === "PAID";
  // A paid invoice alone does not prove that RentalService has accepted the payment.
  const needsOrderSync = isPaid && (normalizeOrderStatus(orderPaymentState) !== "PAID" || status === "PENDING_PAYMENT");
  const showSuccess = isPaid && (needsOrderSync || status === "PAID" || status === "AWAITING_HANDOVER");
  return { isPaid, needsOrderSync, showSuccess };
}

export function resolveManualRefundStatus(
  status?: string | number | null,
  locale?: AppLocale | string | null,
) {
  if (status === null || status === undefined || status === "") {
    return {
      label: pickLocaleText("Không xác định", "Unknown", locale),
      variant: "muted" as const,
      className: undefined,
    };
  }

  const str = String(status).toUpperCase();
  if (str === "COMPLETED" || str.includes("COMPLETE") || str.includes("SUCCESS") || str === "2") {
    return {
      label: pickLocaleText("Đã hoàn thực tế", "Refunded", locale),
      variant: "success" as const,
      className: undefined,
    };
  }
  if (str === "PENDING_TRANSFER" || str.includes("PENDING") || str.includes("WAITING") || str === "1") {
    return {
      label: pickLocaleText("Chờ xử lý chuyển khoản", "Pending transfer", locale),
      variant: "warning" as const,
      className: undefined,
    };
  }
  if (str === "REQUESTED") {
    return {
      label: pickLocaleText("Đã tạo yêu cầu", "Requested", locale),
      variant: "muted" as const,
      className: "border-secondary/30 bg-secondary/10 text-foreground",
    };
  }
  if (str.includes("FAIL") || str.includes("CANCEL") || str.includes("REJECT")) {
    return {
      label: pickLocaleText("Thất bại", "Failed", locale),
      variant: "destructive" as const,
      className: undefined,
    };
  }

  return { label: str, variant: "muted" as const, className: undefined };
}
