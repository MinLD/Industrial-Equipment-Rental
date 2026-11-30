import type { DataTableColumn } from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
import { ClickToCopy } from "@/components/ui/click-to-copy";
import type { AppLocale } from "@/i18n/locales";
import type { AdminManualRefundItem } from "@/types/admin-refunds";
import { formatEquipmentListingRate } from "@/utils/inventory";
import { resolveManualRefundStatus } from "@/utils/order-payment";
import { formatSupplierOrderDate } from "@/utils/supplier-orders";

type AdminTranslate = (
  key: string,
  values?: Record<string, string | number>,
) => string;

export function getManualRefundStatusBadge(
  status?: string | number | null,
  locale?: AppLocale | string | null,
) {
  const resolved = resolveManualRefundStatus(status, locale);
  return (
    <Badge className={resolved.className} variant={resolved.variant}>
      {resolved.label}
    </Badge>
  );
}

export function getAdminManualRefundColumns(
  t: AdminTranslate,
  locale: AppLocale,
): DataTableColumn<AdminManualRefundItem>[] {
  return [
    {
      id: "requirementRef",
      header: t("refunds.columns.requirementRef"),
      minWidth: 170,
      width: 185,
      cell: (item) => (
        <ClickToCopy
          className="font-mono font-bold text-foreground"
          display={item.requirementRef || item.requirementId}
          text={item.requirementRef || item.requirementId}
        />
      ),
    },
    {
      id: "status",
      header: t("common.status"),
      minWidth: 205,
      width: 210,
      cell: (item) => getManualRefundStatusBadge(item.status, locale),
    },
    {
      id: "settlementRef",
      header: t("refunds.columns.settlementRef"),
      minWidth: 145,
      width: 160,
      cell: (item) => (
        <ClickToCopy
          className="font-mono text-xs text-muted-foreground"
          display={item.settlementRef}
          text={item.settlementRef}
        />
      ),
    },
    {
      id: "renterId",
      header: t("refunds.columns.renterId"),
      minWidth: 125,
      width: 135,
      cell: (item) => (
        <ClickToCopy
          className="font-mono text-xs text-muted-foreground"
          display={item.renterId ? `${item.renterId.slice(0, 8)}...` : null}
          text={item.renterId}
        />
      ),
    },
    {
      id: "amount",
      header: t("refunds.columns.amount"),
      minWidth: 135,
      width: 145,
      cell: (item) => (
        <span className="font-bold text-primary tabular-nums">
          {formatEquipmentListingRate(
            item.amount,
            item.currency || "VND",
            locale,
          )}
        </span>
      ),
    },
    {
      id: "createdAt",
      header: t("refunds.columns.requestedAt"),
      minWidth: 125,
      width: 135,
      cell: (item) => (
        <span className="whitespace-nowrap font-medium text-muted-foreground text-xs">
          {formatSupplierOrderDate(item.createdAt, true, locale)}
        </span>
      ),
    },
    {
      id: "completedAt",
      header: t("common.completedAt"),
      minWidth: 125,
      width: 135,
      cell: (item) => (
        <span className="whitespace-nowrap font-medium text-muted-foreground text-xs">
          {formatSupplierOrderDate(item.completedAt, true, locale)}
        </span>
      ),
    },
  ];
}
