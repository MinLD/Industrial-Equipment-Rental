import type { DataTableColumn } from "@/components/data-table";
import { ClickToCopy } from "@/components/ui/click-to-copy";
import type { AdminOrderSummary } from "@/types/admin-orders";
import { OrderStatusBadge } from "@/components/own/orders/order-status-badge";
import {
  formatAdminCurrency,
  formatAdminDateTime,
} from "@/components/admin/admin-format";

type TranslateFn = (
  key: string,
  values?: Record<string, string | number>,
) => string;

export function getAdminOrderColumns(
  t: TranslateFn,
  locale: string,
): DataTableColumn<AdminOrderSummary>[] {
  return [
    {
      truncate: true,
      id: "orderCode",
      header: t("orders.columns.orderCode"),
      minWidth: 175,
      width: 185,
      cell: (order) => (
        <ClickToCopy
          className="font-bold text-foreground"
          display={order.orderCode || order.orderId}
          text={order.orderCode || order.orderId}
        />
      ),
    },
    {
      id: "status",
      header: t("orders.columns.status"),
      minWidth: 240,
      width: 240,
      cell: (order) => <OrderStatusBadge status={order.status} />,
    },
    {
      id: "itemCount",
      header: t("orders.columns.itemCount"),
      minWidth: 105,
      width: 115,
      cell: (order) => (
        <span className="tabular-nums font-medium text-foreground">
          {t("orders.columns.itemCountValue", { count: order.itemCount })}
        </span>
      ),
    },
    {
      id: "totalAmount",
      header: t("orders.columns.totalAmount"),
      minWidth: 190,
      width: 190,
      cell: (order) => (
        <span className="font-bold text-primary tabular-nums">
          {formatAdminCurrency(order.totalAmount, order.currency, locale)}
        </span>
      ),
    },
    {
      truncate: true,
      id: "invoiceRef",
      header: t("orders.columns.invoiceRef"),
      minWidth: 155,
      width: 170,
      cell: (order) => (
        <ClickToCopy
          className="font-mono text-xs text-muted-foreground"
          text={order.invoiceRef}
        />
      ),
    },
    {
      id: "createdAt",
      header: t("orders.columns.createdAt"),
      minWidth: 125,
      width: 135,
      cell: (order) => (
        <span className="whitespace-nowrap font-medium text-muted-foreground">
          {formatAdminDateTime(order.createdAt, locale, {
            useHoChiMinhTimeZone: true,
          })}
        </span>
      ),
    },
    {
      id: "paidAt",
      header: t("orders.columns.paidAt"),
      minWidth: 125,
      width: 135,
      cell: (order) => (
        <span className="whitespace-nowrap font-medium text-muted-foreground">
          {formatAdminDateTime(order.paidAt, locale, {
            useHoChiMinhTimeZone: true,
          })}
        </span>
      ),
    },
  ];
}
