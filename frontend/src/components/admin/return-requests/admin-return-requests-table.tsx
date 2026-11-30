"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import type { AppLocale } from "@/i18n/locales";
import { getAdminReturnRequests } from "@/services/admin-return-requests-service";
import type {
  AdminReturnRequestsFilters,
  AdminReturnRequestSummary,
} from "@/types/rental-returns";
import { formatReturnRequestStatus } from "@/utils/rental-returns";
import { getAdminReturnRequestColumns } from "./admin-return-request-columns";
import { AdminReturnRequestDetailDrawer } from "./admin-return-request-detail-drawer";

export function AdminReturnRequestsTable() {
  const t = useTranslations("admin");
  const locale = useLocale() as AppLocale;
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const tableRefreshRef = useRef<(() => void) | null>(null);

  const columns = useMemo(
    () => getAdminReturnRequestColumns(t, locale),
    [t, locale],
  );

  const handleOpenDetail = useCallback((item: AdminReturnRequestSummary) => {
    setSelectedRequestId(item.returnRequestId);
    setIsDrawerOpen(true);
  }, []);

  const handleRefreshTable = useCallback(() => {
    tableRefreshRef.current?.();
  }, []);

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden bg-background">
      <DataTable<AdminReturnRequestSummary, AdminReturnRequestsFilters>
        actionsHeader={t("common.actions")}
        bodyClassName="min-h-[260px]"
        className="h-full"
        columns={columns}
        csvColumns={[
          {
            header: t("returnRequests.columns.orderCode"),
            value: (item) => item.orderCode ?? item.orderId,
          },
          {
            header: t("returnRequests.columns.csvRequestId"),
            value: "returnRequestId",
          },
          {
            header: t("common.status"),
            value: (item) => formatReturnRequestStatus(item.status, locale).label,
          },
          {
            header: t("returnRequests.columns.csvOverdue"),
            value: (item) => (item.isOverdue ? t("common.yes") : t("common.no")),
          },
          {
            header: t("returnRequests.columns.csvTotalUnits"),
            value: "totalUnits",
          },
          {
            header: t("returnRequests.columns.csvDisputedUnits"),
            value: "disputedUnits",
          },
          {
            header: t("returnRequests.columns.csvActionableUnits"),
            value: "actionableUnits",
          },
          {
            header: t("returnRequests.columns.csvSubmittedAt"),
            value: "submittedAt",
          },
          {
            header: t("returnRequests.columns.confirmationDeadlineAt"),
            value: "confirmationDeadlineAt",
          },
        ]}
        csvFilename="danh-sach-yeu-cau-tra-may-admin.csv"
        description={t("returnRequests.description")}
        emptyState={t("returnRequests.emptyState")}
        fetchData={getAdminReturnRequests}
        getRowId={(item) => item.returnRequestId}
        initialPageSize={20}
        pageSizeOptions={[10, 20, 50, 100]}
        renderFilters={({ filters, setFilters }) => (
          <select
            aria-label={t("returnRequests.filterStatusAria")}
            className="h-10 w-full cursor-pointer rounded border border-input bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary sm:w-64"
            onChange={(event) => {
              const val = event.target.value;
              setFilters({
                ...filters,
                disputed: val === "disputed" ? true : undefined,
                overdue: val === "overdue" ? true : undefined,
              });
            }}
            value={filters.disputed ? "disputed" : filters.overdue ? "overdue" : ""}
          >
            <option value="">{t("returnRequests.filterAll")}</option>
            <option value="disputed">{t("returnRequests.filterDisputed")}</option>
            <option value="overdue">{t("returnRequests.filterOverdue")}</option>
          </select>
        )}
        renderRowActions={(item) => (
          <Button
            aria-label={t("returnRequests.viewDetailAria", {
              code: item.orderCode || item.returnRequestId,
            })}
            onClick={() => handleOpenDetail(item)}
            size="sm"
            type="button"
            variant="default"
          >
            {t("common.details")}
          </Button>
        )}
        renderToolbarActions={({ refresh }) => {
          tableRefreshRef.current = refresh;
          return null;
        }}
        title={t("returnRequests.title")}
      />

      <AdminReturnRequestDetailDrawer
        onOpenChange={setIsDrawerOpen}
        onRefresh={handleRefreshTable}
        open={isDrawerOpen}
        requestId={selectedRequestId}
      />
    </div>
  );
}
