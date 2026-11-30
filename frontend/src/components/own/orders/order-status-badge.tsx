"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";

const STATUS_KEYS = {
  PENDINGPAYMENT: "orderStatuses.PENDINGPAYMENT",
  PAID: "orderStatuses.PAID",
  PENDINGSUPPLIERCONFIRMATION: "orderStatuses.PENDINGSUPPLIERCONFIRMATION",
  AWAITINGHANDOVER: "orderStatuses.AWAITINGHANDOVER",
  INRENTAL: "orderStatuses.INRENTAL",
  PENDINGSETTLEMENT: "orderStatuses.PENDINGSETTLEMENT",
  COMPLETED: "orderStatuses.COMPLETED",
  REJECTED: "orderStatuses.REJECTED",
  EXPIRED: "orderStatuses.EXPIRED",
  CANCELLED: "orderStatuses.CANCELLED",
  CANCELED: "orderStatuses.CANCELED",
} as const;

export function OrderStatusBadge({ status }: { status: string }) {
  const t = useTranslations("common");
  const normalized = status?.toUpperCase().replace(/[\s_-]/g, "") ?? "";
  const variant =
    normalized === "PENDINGSUPPLIERCONFIRMATION" || normalized === "PENDINGPAYMENT"
      ? "warning"
      : normalized === "REJECTED" || normalized === "CANCELLED" || normalized === "CANCELED" || normalized === "EXPIRED"
        ? "destructive"
        : normalized === "COMPLETED"
          ? "success"
          : normalized === "PAID" || normalized === "INRENTAL"
            ? "default"
            : "muted";

  const statusKey = STATUS_KEYS[normalized as keyof typeof STATUS_KEYS];
  return <Badge variant={variant}>{statusKey ? t(statusKey) : status}</Badge>;
}
