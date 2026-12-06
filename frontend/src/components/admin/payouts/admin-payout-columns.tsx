import type { DataTableColumn } from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
import { ClickToCopy } from "@/components/ui/click-to-copy";
import {
  formatAdminCurrency,
  formatAdminDateTime,
} from "@/components/admin/admin-format";
import type { AdminPayoutListItem } from "@/types/admin-payouts";

const PAYOUT_STATUS_KEYS = new Set([
  "ALL",
  "PENDING_PAYOUT",
  "PENDING",
  "WAITING",
  "PROCESSING",
  "COMPLETED",
  "SUCCESS",
  "FAILED",
  "CANCELLED",
  "REJECTED",
  "UNMATCHED",
]);

export function getPayoutStatusLabel(
  status: string | null | undefined,
  t: (key: string) => string,
): string {
  if (!status) return "";
  const upper = status.toUpperCase();
  if (PAYOUT_STATUS_KEYS.has(upper)) {
    return t(`payouts.statusLabels.${upper}`);
  }
  return status;
}

export function getPayoutStatusBadge(
  status: string | null | undefined,
  t: (key: string) => string,
) {
  if (!status) {
    return <Badge variant="muted">{t("common.unknown")}</Badge>;
  }

  const str = String(status).toUpperCase();
  if (str.includes("COMPLETE") || str.includes("SUCCESS")) {
    return <Badge variant="success">{t("payouts.badges.completed")}</Badge>;
  }
  if (
    str.includes("PENDING") ||
    str.includes("WAITING") ||
    str.includes("PROCESSING")
  ) {
    return <Badge variant="warning">{t("payouts.badges.pending")}</Badge>;
  }
  if (
    str.includes("FAIL") ||
    str.includes("CANCEL") ||
    str.includes("REJECT")
  ) {
    return <Badge variant="destructive">{t("payouts.badges.failed")}</Badge>;
  }

  return <Badge variant="muted">{str}</Badge>;
}

export function getAdminPayoutColumns(
  t: (key: string) => string,
  locale: string,
): DataTableColumn<AdminPayoutListItem>[] {
  return [
    {
      truncate: true,
      id: "payoutRef",
      header: t("payouts.columns.payoutRef"),
      minWidth: 170,
      width: 185,
      cell: (item) => (
        <ClickToCopy
          className="font-mono font-bold text-foreground"
          display={item.payoutRef || item.payoutId}
          text={item.payoutRef || item.payoutId}
        />
      ),
    },
    {
      id: "status",
      header: t("common.status"),
      minWidth: 240,
      width: 240,
      cell: (item) => getPayoutStatusBadge(item.status, t),
    },
    {
      truncate: true,
      id: "orderCode",
      header: t("payouts.columns.orderCode"),
      minWidth: 175,
      width: 185,
      cell: (item) => {
        const code = item.orderCode || item.rentalOrderId;
        return (
          <ClickToCopy
            className="font-medium text-foreground"
            display={code}
            text={code}
          />
        );
      },
    },
    {
      truncate: true,
      id: "supplierId",
      header: t("payouts.columns.supplier"),
      minWidth: 115,
      width: 125,
      cell: (item) => (
        <ClickToCopy
          className="font-mono text-xs text-muted-foreground"
          display={item.supplierId ? `${item.supplierId.slice(0, 8)}...` : null}
          text={item.supplierId}
        />
      ),
    },
    {
      id: "amount",
      header: t("payouts.columns.amount"),
      minWidth: 190,
      width: 190,
      cell: (item) => (
        <span className="font-bold text-success tabular-nums">
          {formatAdminCurrency(item.amount, item.currency || "VND", locale)}
        </span>
      ),
    },
    {
      id: "rentalAmount",
      header: t("payouts.columns.rentalAmount"),
      minWidth: 190,
      width: 190,
      cell: (item) => (
        <span className="tabular-nums font-medium text-foreground">
          {item.rentalAmount !== undefined
            ? formatAdminCurrency(
                item.rentalAmount,
                item.currency || "VND",
                locale,
              )
            : "—"}
        </span>
      ),
    },
    {
      id: "platformFeeAmount",
      header: t("payouts.columns.platformFee"),
      minWidth: 190,
      width: 190,
      cell: (item) => (
        <span className="tabular-nums text-muted-foreground">
          {item.platformFeeAmount !== undefined
            ? formatAdminCurrency(
                item.platformFeeAmount,
                item.currency || "VND",
                locale,
              )
            : "—"}
        </span>
      ),
    },
    {
      id: "finalDeductionAmount",
      header: t("payouts.columns.deduction"),
      minWidth: 190,
      width: 190,
      cell: (item) => (
        <span className="tabular-nums text-muted-foreground">
          {item.finalDeductionAmount !== undefined
            ? formatAdminCurrency(
                item.finalDeductionAmount,
                item.currency || "VND",
                locale,
              )
            : "—"}
        </span>
      ),
    },
    {
      id: "createdAt",
      header: t("common.createdAt"),
      minWidth: 125,
      width: 135,
      cell: (item) => (
        <span className="whitespace-nowrap font-medium text-muted-foreground text-xs">
          {formatAdminDateTime(item.createdAt, locale, {
            useHoChiMinhTimeZone: true,
          })}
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
          {formatAdminDateTime(item.completedAt, locale, {
            useHoChiMinhTimeZone: true,
          })}
        </span>
      ),
    },
  ];
}
