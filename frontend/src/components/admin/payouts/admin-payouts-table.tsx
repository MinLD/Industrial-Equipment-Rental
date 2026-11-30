"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import {
  formatAdminCurrency,
  formatAdminDateTime,
} from "@/components/admin/admin-format";
import type { ApiResult } from "@/services/api-error";
import type {
  AdminPayoutFilters,
  AdminPayoutListItem,
} from "@/types/admin-payouts";
import type {
  DataTableFetchParams,
  DataTableFetchResult,
} from "@/types/data-table";
import { getAdminPayoutColumns, getPayoutStatusLabel } from "./admin-payout-columns";
import { AdminPayoutDetailDrawer } from "./admin-payout-detail-drawer";

type AdminPayoutsTableProps = {
  fetchPayouts: (
    params: DataTableFetchParams<AdminPayoutFilters>,
  ) => Promise<ApiResult<DataTableFetchResult<AdminPayoutListItem>>>;
};

export function AdminPayoutsTable({ fetchPayouts }: AdminPayoutsTableProps) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const [selectedPayout, setSelectedPayout] =
    useState<AdminPayoutListItem | null>(null);

  const tableRefreshRef = useRef<(() => void) | null>(null);

  const columns = useMemo(() => getAdminPayoutColumns(t, locale), [t, locale]);

  const handleOpenDetail = useCallback((item: AdminPayoutListItem) => {
    setSelectedPayout(item);
  }, []);

  const handleCloseDetail = useCallback((open: boolean) => {
    if (!open) {
      setSelectedPayout(null);
    }
  }, []);

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden bg-background">
      <DataTable<AdminPayoutListItem, AdminPayoutFilters>
        actionsHeader={t("common.actions")}
        bodyClassName="min-h-[260px]"
        className="h-full"
        columns={columns}
        csvColumns={[
          {
            header: t("payouts.columns.payoutRef"),
            value: (item) => item.payoutRef ?? item.payoutId,
          },
          {
            header: t("common.status"),
            value: (item) => getPayoutStatusLabel(item.status, t),
          },
          {
            header: t("payouts.columns.orderCode"),
            value: (item) => item.orderCode ?? item.rentalOrderId ?? "",
          },
          { header: t("payouts.columns.supplierId"), value: (item) => item.supplierId ?? "" },
          {
            header: t("payouts.columns.amount"),
            value: (item) =>
              formatAdminCurrency(item.amount, item.currency || "VND", locale),
          },
          {
            header: t("payouts.columns.originalRentalAmount"),
            value: (item) =>
              item.rentalAmount !== undefined
                ? formatAdminCurrency(
                    item.rentalAmount,
                    item.currency || "VND",
                    locale,
                  )
                : "",
          },
          {
            header: t("payouts.columns.platformFee"),
            value: (item) =>
              item.platformFeeAmount !== undefined
                ? formatAdminCurrency(
                    item.platformFeeAmount,
                    item.currency || "VND",
                    locale,
                  )
                : "",
          },
          {
            header: t("payouts.columns.penaltyDeduction"),
            value: (item) =>
              item.finalDeductionAmount !== undefined
                ? formatAdminCurrency(
                    item.finalDeductionAmount,
                    item.currency || "VND",
                    locale,
                  )
                : "",
          },
          {
            header: t("payouts.columns.recipientBank"),
            value: (item) => item.recipientBankCode ?? "",
          },
          {
            header: t("payouts.columns.recipientAccountNumber"),
            value: (item) => item.recipientAccountNumber ?? "",
          },
          {
            header: t("payouts.columns.recipientAccountHolder"),
            value: (item) => item.recipientAccountHolderName ?? "",
          },
          {
            header: t("payouts.columns.qrLink"),
            value: (item) => item.qrUrl ?? "",
          },
          {
            header: t("payouts.columns.transferCode"),
            value: (item) =>
              item.transferCode ?? item.externalTransferReference ?? "",
          },
          {
            header: t("common.createdAt"),
            value: (item) =>
              formatAdminDateTime(item.createdAt, locale, {
                useHoChiMinhTimeZone: true,
              }),
          },
          {
            header: t("common.completedAt"),
            value: (item) =>
              formatAdminDateTime(item.completedAt, locale, {
                useHoChiMinhTimeZone: true,
              }),
          },
        ]}
        csvFilename="danh-sach-quyet-toan-chi-tra.csv"
        description={t("payouts.description")}
        emptyState={t("payouts.emptyState")}
        fetchData={fetchPayouts}
        getRowId={(item) => item.payoutId}
        initialFilterParams={{ status: "ALL" }}
        initialPageSize={20}
        onRowDoubleClick={(row) => {
          handleOpenDetail(row);
        }}
        renderFilters={({ filters, setFilters }) => (
          <select
            aria-label={t("payouts.filterStatusAria")}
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
            <option value="PENDING_PAYOUT">{t("payouts.filterPending")}</option>
            <option value="COMPLETED">{t("payouts.filterCompleted")}</option>
          </select>
        )}
        renderRowActions={(row) => {
          const statusStr = String(row.status || "").toUpperCase();
          const isPending =
            statusStr.includes("PENDING") ||
            statusStr.includes("WAITING") ||
            statusStr.includes("PROCESSING") ||
            statusStr === "1";
          return (
            <div className="flex justify-end gap-1">
              <Button
                aria-label={
                  isPending
                    ? t("payouts.transferAria")
                    : t("payouts.viewDetailAria")
                }
                className="h-8 px-3 text-xs font-semibold"
                onClick={() => handleOpenDetail(row)}
                size="sm"
                title={
                  isPending
                    ? t("payouts.transferAria")
                    : t("payouts.viewDetailAria")
                }
                type="button"
                variant="default"
              >
                {isPending ? t("payouts.transferButton") : t("common.details")}
              </Button>
            </div>
          );
        }}
        renderToolbarActions={({ refresh }) => {
          tableRefreshRef.current = refresh;
          return null;
        }}
        searchPlaceholder={t("payouts.searchPlaceholder")}
        title={t("payouts.title")}
      />

      <AdminPayoutDetailDrawer
        onOpenChange={handleCloseDetail}
        open={Boolean(selectedPayout)}
        payout={selectedPayout}
      />
    </div>
  );
}
