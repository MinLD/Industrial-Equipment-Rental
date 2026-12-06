import type { DataTableColumn } from "@/components/data-table/data-table";
import { Badge } from "@/components/ui/badge";
import { ClickToCopy } from "@/components/ui/click-to-copy";
import { getIntlLocale, type AppLocale } from "@/i18n/locales";
import type { AdminReturnRequestSummary } from "@/types/rental-returns";
import { formatReturnRequestStatus } from "@/utils/rental-returns";

type AdminTranslate = (
  key: string,
  values?: Record<string, string | number>,
) => string;

function formatDate(value: string | null | undefined, locale: AppLocale) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(getIntlLocale(locale), {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

export function getAdminReturnRequestColumns(
  t: AdminTranslate,
  locale: AppLocale,
): DataTableColumn<AdminReturnRequestSummary>[] {
  return [
    {
      truncate: true,
      id: "orderCode",
      header: t("returnRequests.columns.orderCode"),
      minWidth: 170,
      width: 190,
      cell: (row) => (
        <ClickToCopy
          className="font-bold text-foreground"
          display={row.orderCode || row.orderId}
          text={row.orderCode || row.orderId}
        />
      ),
    },
    {
      truncate: true,
      id: "returnRequestId",
      header: t("returnRequests.columns.requestId"),
      minWidth: 140,
      width: 150,
      cell: (row) => (
        <ClickToCopy
          className="font-mono text-xs text-muted-foreground"
          display={row.returnRequestId.slice(0, 8)}
          text={row.returnRequestId}
        />
      ),
    },
    {
      minWidth: 240,
      id: "status",
      lines: 2,
      header: t("common.status"),
      width: 240,
      cell: (row) => {
        const { label, variant } = formatReturnRequestStatus(
          row.status,
          locale,
        );
        return (
          <div className="flex min-w-0 flex-col items-start gap-1.5">
            <Badge variant={variant}>{label}</Badge>
            {row.isOverdue && (
              <Badge variant="destructive">
                {t("returnRequests.overdueBadge")}
              </Badge>
            )}
          </div>
        );
      },
    },
    {
      id: "units",
      lines: 3,
      header: t("returnRequests.columns.units"),
      width: 150,
      cell: (row) => (
        <div className="text-xs space-y-0.5">
          <span className="tabular-nums font-medium text-foreground">
            {t("returnRequests.columns.totalUnits", { count: row.totalUnits })}
          </span>
          {row.disputedUnits > 0 && (
            <p className="text-rose-700 font-semibold">
              {t("returnRequests.columns.disputedUnits", {
                count: row.disputedUnits,
              })}
            </p>
          )}
          {row.actionableUnits > 0 && (
            <p className="text-amber-700">
              {t("returnRequests.columns.actionableUnits", {
                count: row.actionableUnits,
              })}
            </p>
          )}
        </div>
      ),
    },
    {
      id: "submittedAt",
      header: t("returnRequests.columns.submittedAt"),
      minWidth: 150,
      width: 160,
      cell: (row) => (
        <span className="whitespace-nowrap font-medium text-muted-foreground">
          {formatDate(row.submittedAt, locale)}
        </span>
      ),
    },
    {
      id: "confirmationDeadlineAt",
      header: t("returnRequests.columns.confirmationDeadlineAt"),
      minWidth: 150,
      width: 160,
      cell: (row) => (
        <span className="whitespace-nowrap font-medium text-muted-foreground">
          {formatDate(row.confirmationDeadlineAt, locale)}
        </span>
      ),
    },
  ];
}
