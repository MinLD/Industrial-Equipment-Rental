"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import type { AppLocale } from "@/i18n/locales";
import { getAdminManualRefundsAction } from "@/services/actions/admin-refunds-actions";
import type {
  AdminManualRefundFilters,
  AdminManualRefundItem,
} from "@/types/admin-refunds";
import { formatEquipmentListingRate } from "@/utils/inventory";
import { resolveManualRefundStatus } from "@/utils/order-payment";
import { formatSupplierOrderDate } from "@/utils/supplier-orders";
import { getAdminManualRefundColumns } from "./admin-refund-columns";
import { AdminRefundDetailDrawer } from "./admin-refund-detail-drawer";

export function AdminRefundsTable({ fetchRefunds = getAdminManualRefundsAction }: { fetchRefunds?: typeof getAdminManualRefundsAction }) {
  const t = useTranslations("admin");
  const locale = useLocale() as AppLocale;
  const [selectedRefundItem, setSelectedRefundItem] =
    useState<AdminManualRefundItem | null>(null);
  const tableRefreshRef = useRef<(() => void) | null>(null);

  const columns = useMemo(
    () => getAdminManualRefundColumns(t, locale),
    [t, locale],
  );

  const handleOpenDetail = useCallback((item: AdminManualRefundItem) => {
    setSelectedRefundItem(item);
  }, []);

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden bg-background">
      <DataTable<AdminManualRefundItem, AdminManualRefundFilters>
        actionsHeader={t("common.actions")}
        bodyClassName="min-h-[260px]"
        className="h-full"
        columns={columns}
        csvColumns={[
          {
            header: t("refunds.columns.requirementRef"),
            value: (item) => item.requirementRef ?? item.requirementId,
          },
          {
            header: t("common.status"),
            value: (item) => resolveManualRefundStatus(item.status, locale).label,
          },
          {
            header: t("refunds.columns.settlementRef"),
            value: (item) => item.settlementRef ?? "",
          },
          {
            header: t("refunds.columns.renterId"),
            value: (item) => item.renterId ?? "",
          },
          {
            header: t("refunds.columns.csvAmount"),
            value: (item) =>
              formatEquipmentListingRate(
                item.amount,
                item.currency || "VND",
                locale,
              ),
          },
          {
            header: t("refunds.columns.recipientBank"),
            value: (item) => item.recipientBankCode ?? "",
          },
          {
            header: t("refunds.columns.recipientAccountNumber"),
            value: (item) => item.recipientAccountNumber ?? "",
          },
          {
            header: t("refunds.columns.accountHolder"),
            value: (item) => item.recipientAccountHolderName ?? "",
          },
          {
            header: t("refunds.columns.transferCode"),
            value: (item) => item.transferCode ?? "",
          },
          {
            header: t("refunds.columns.requestedAt"),
            value: (item) => formatSupplierOrderDate(item.createdAt, true, locale),
          },
          {
            header: t("common.completedAt"),
            value: (item) => formatSupplierOrderDate(item.completedAt, true, locale),
          },
        ]}
        csvFilename="danh-sach-hoan-tien-coc.csv"
        description={t("refunds.description")}
        emptyState={t("refunds.emptyState")}
        fetchData={fetchRefunds}
        getRowId={(item) => item.requirementId}
        initialFilterParams={{ status: "ALL" }}
        initialPageSize={20}
        onRowDoubleClick={handleOpenDetail}
        pageSizeOptions={[10, 20, 50, 100]}
        renderFilters={({ filters, setFilters }) => (
          <select
            aria-label={t("refunds.filterStatusAria")}
            className="h-10 w-full cursor-pointer rounded border border-input bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary sm:w-48"
            onChange={(event) => {
              setFilters({
                ...filters,
                status: event.target.value || undefined,
              });
            }}
            value={filters.status ?? "ALL"}
          >
            <option value="ALL">{t("common.allStatuses")}</option>
            <option value="REQUESTED">{t("refunds.statuses.REQUESTED")}</option>
            <option value="PENDING_TRANSFER">
              {t("refunds.statuses.PENDING_TRANSFER")}
            </option>
            <option value="COMPLETED">{t("refunds.statuses.COMPLETED")}</option>
          </select>
        )}
        renderRowActions={(row) => {
          const statusStr = String(row.status || "").toUpperCase();
          const isPending =
            statusStr === "PENDING_TRANSFER" ||
            statusStr === "REQUESTED" ||
            statusStr.includes("PENDING") ||
            statusStr.includes("WAITING") ||
            statusStr === "1";

          return (
            <div className="flex justify-end gap-1">
              <Button
                aria-label={
                  isPending
                    ? t("refunds.transferAria")
                    : t("refunds.viewDetailAria")
                }
                className="h-8 px-3 text-xs font-semibold"
                onClick={() => handleOpenDetail(row)}
                size="sm"
                type="button"
                variant="default"
              >
                {isPending ? t("refunds.transferButton") : t("common.details")}
              </Button>
            </div>
          );
        }}
        renderToolbarActions={({ refresh }) => {
          tableRefreshRef.current = refresh;
          return null;
        }}
        searchPlaceholder={t("refunds.searchPlaceholder")}
        title={t("refunds.title")}
      />

      <AdminRefundDetailDrawer
        item={selectedRefundItem}
        onOpenChange={(open) => {
          if (!open) setSelectedRefundItem(null);
        }}
        open={Boolean(selectedRefundItem)}
      />
    </div>
  );
}
