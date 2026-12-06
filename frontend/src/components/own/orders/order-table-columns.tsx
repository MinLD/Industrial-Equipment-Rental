import type { DataTableColumn } from "@/components/data-table";
import { ClickToCopy } from "@/components/ui/click-to-copy";
import type { SupplierOrderSummary } from "@/types/supplier-orders";
import { OrderStatusBadge } from "./order-status-badge";

type OwnTranslator = (key: string) => string;

function formatCurrencyRate(
  amount: number | null | undefined,
  currency: string | null | undefined,
  intlLocale: string,
): string {
  if (amount == null || !Number.isFinite(amount)) return "—";
  if (currency) {
    try {
      return new Intl.NumberFormat(intlLocale, {
        style: "currency",
        currency,
        currencyDisplay: "code",
      }).format(amount);
    } catch {
      // Preserve non-ISO currency codes.
    }
  }
  return `${new Intl.NumberFormat(intlLocale).format(amount)}${currency ? ` ${currency}` : ""}`;
}

function formatOrderDate(
  value: string | null | undefined,
  intlLocale: string,
  withTime = true,
): string {
  if (!value) return "—";
  const date = new Date(
    value.length === 10 ? `${value}T00:00:00+07:00` : value,
  );
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat(intlLocale, {
    dateStyle: "short",
    ...(withTime ? { timeStyle: "short" as const } : {}),
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

export function createOrderColumns(
  t: OwnTranslator,
  intlLocale: string,
): DataTableColumn<SupplierOrderSummary>[] {
  return [
    {
      truncate: true,
      id: "subOrderCode",
      header: t("orders.columns.subOrderCode"),
      minWidth: 200,
      width: 220,
      cell: (order) => (
        <ClickToCopy
          className="font-semibold text-foreground"
          text={order.subOrderCode || order.subOrderId}
        />
      ),
    },
    {
      truncate: true,
      id: "orderCode",
      header: t("orders.columns.orderCode"),
      minWidth: 170,
      width: 190,
      cell: (order) => (
        <ClickToCopy
          className="font-medium text-foreground"
          text={order.orderCode}
        />
      ),
    },
    {
      minWidth: 240,
      id: "status",
      header: t("orders.columns.status"),
      width: 240,
      cell: (order) => <OrderStatusBadge status={order.status} />,
    },
    {
      id: "itemCount",
      header: t("orders.columns.itemCount"),
      headerClassName: "whitespace-nowrap",
      minWidth: 150,
      width: 150,
      cell: (order) => order.itemCount,
    },
    {
      minWidth: 190,
      id: "totalRentalAmount",
      header: t("orders.columns.totalRentalAmount"),
      width: 190,
      cell: (order) =>
        formatCurrencyRate(order.totalRentalAmount, order.currency, intlLocale),
    },
    {
      minWidth: 190,
      id: "totalDepositAmount",
      header: t("orders.columns.totalDepositAmount"),
      width: 190,
      cell: (order) =>
        formatCurrencyRate(
          order.totalDepositAmount,
          order.currency,
          intlLocale,
        ),
    },
    {
      minWidth: 190,
      id: "totalAmount",
      header: t("orders.columns.totalAmount"),
      width: 190,
      cell: (order) => (
        <span className="font-semibold">
          {formatCurrencyRate(order.totalAmount, order.currency, intlLocale)}
        </span>
      ),
    },
    {
      id: "createdAt",
      header: t("orders.columns.createdAt"),
      minWidth: 170,
      width: 175,
      cell: (order) => (
        <span className="whitespace-nowrap font-medium text-muted-foreground">
          {formatOrderDate(order.createdAt, intlLocale)}
        </span>
      ),
    },
    {
      id: "paidAt",
      header: t("orders.columns.paidAt"),
      minWidth: 170,
      width: 175,
      cell: (order) => (
        <span className="whitespace-nowrap font-medium text-muted-foreground">
          {formatOrderDate(order.paidAt, intlLocale)}
        </span>
      ),
    },
  ];
}
