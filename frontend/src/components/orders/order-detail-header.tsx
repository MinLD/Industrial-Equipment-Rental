"use client";

import { useTranslations } from "next-intl";

import { OrderCancelAction } from "@/components/orders/order-cancel-action";
import { useOrderPayment } from "@/providers/order-payment-provider";
import { normalizeOrderStatus } from "@/utils/order-payment";

const KNOWN_ORDER_STATUSES = new Set([
  "PENDING_PAYMENT",
  "AWAITING_HANDOVER",
  "IN_RENTAL",
  "PENDING_SETTLEMENT",
  "COMPLETED",
  "REJECTED",
  "EXPIRED",
  "CANCELLED",
  "PAID",
]);

export function OrderDetailHeader({ createdAtLabel }: { createdAtLabel: string }) {
  const t = useTranslations("orders");
  const { order, isPaid, needsOrderSync } = useOrderPayment();
  const normalizedStatus = normalizeOrderStatus(order.status);
  const isPendingPayment = normalizedStatus === "PENDING_PAYMENT";
  const isWaitingConfirmation = normalizedStatus === "PAID";
  const canCancel = isWaitingConfirmation || (isPendingPayment && !isPaid);
  const statusLabel = KNOWN_ORDER_STATUSES.has(normalizedStatus)
    ? t(`statuses.${normalizedStatus}`)
    : order.status;
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-4 rounded-lg border border-border bg-background p-5 shadow-sm sm:p-7">
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{t("detail.headerSubtitle")}</p>
        <h1 className="mt-1 break-words text-xl font-bold sm:text-2xl">{order.orderCode ?? order.orderId}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("detail.orderedAt", { date: createdAtLabel })}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${isPendingPayment && !isPaid ? "border-primary/30 text-primary" : "border-border text-foreground"}`}>
          {needsOrderSync ? t("detail.updatingOrder") : statusLabel}
        </span>
        {canCancel && <OrderCancelAction orderId={order.orderId} />}
      </div>
    </header>
  );
}
