"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { OrderSortSelect } from "@/components/orders/order-sort-select";
import { DEFAULT_RENTAL_SORT } from "@/lib/validations/rental-sort";
import {
  getAdminOrderDetail,
  getAdminOrders,
} from "@/services/admin-orders-service";
import type {
  AdminOrderDetail,
  AdminOrderFilters,
  AdminOrderSummary,
} from "@/types/admin-orders";
import { formatAdminDateTime } from "@/components/admin/admin-format";
import { getAdminOrderColumns } from "./admin-order-columns";
import { AdminOrderDetailDrawer } from "./admin-order-detail-drawer";

const ORDER_STATUS_KEYS = [
  "PENDING_PAYMENT",
  "PAID",
  "AWAITING_HANDOVER",
  "IN_RENTAL",
  "PENDING_SETTLEMENT",
  "COMPLETED",
  "REJECTED",
  "EXPIRED",
  "CANCELLED",
] as const;

export function AdminOrdersTable() {
  const t = useTranslations("admin");
  const locale = useLocale();
  const [selectedOrder, setSelectedOrder] = useState<AdminOrderSummary | null>(null);
  const [orderDetail, setOrderDetail] = useState<AdminOrderDetail | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const tableRefreshRef = useRef<(() => void) | null>(null);

  const columns = useMemo(() => getAdminOrderColumns(t, locale), [t, locale]);

  const handleOpenDetail = useCallback(async (summary: AdminOrderSummary) => {
    setSelectedOrder(summary);
    setIsLoadingDetail(true);
    setDetailError(null);
    try {
      const result = await getAdminOrderDetail(summary.orderId);
      if (result.success) {
        setOrderDetail(result.data);
      } else {
        setDetailError(result.error.message);
      }
    } catch {
      setDetailError(t("orders.loadDetailError"));
    } finally {
      setIsLoadingDetail(false);
    }
  }, [t]);

  const handleRefreshDetail = useCallback(() => {
    if (selectedOrder) {
      void handleOpenDetail(selectedOrder);
    }
  }, [selectedOrder, handleOpenDetail]);

  const handleCloseDetail = useCallback(() => {
    setSelectedOrder(null);
    setOrderDetail(null);
    setDetailError(null);
  }, []);

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden bg-background">
      <DataTable<AdminOrderSummary, AdminOrderFilters>
        bodyClassName="min-h-[260px]"
        className="h-full"
        columns={columns}
        csvColumns={[
          { header: t("orders.columns.orderCode"), value: (order) => order.orderCode ?? order.orderId },
          { header: t("orders.columns.status"), value: "status" },
          { header: t("orders.columns.renterId"), value: "renterId" },
          {
            header: t("orders.columns.itemCount"),
            value: (order) => t("orders.columns.itemCountValue", { count: order.itemCount }),
          },
          { header: t("orders.columns.rentalAmount"), value: "totalRentalAmount" },
          { header: t("orders.columns.depositAmount"), value: "totalDepositAmount" },
          { header: t("orders.columns.totalAmount"), value: "totalAmount" },
          { header: t("orders.columns.invoiceRef"), value: (order) => order.invoiceRef ?? "" },
          {
            header: t("orders.columns.createdAt"),
            value: (order) =>
              formatAdminDateTime(order.createdAt, locale, {
                useHoChiMinhTimeZone: true,
              }),
          },
          {
            header: t("orders.columns.paidAt"),
            value: (order) =>
              formatAdminDateTime(order.paidAt, locale, {
                useHoChiMinhTimeZone: true,
              }),
          },
        ]}
        csvFilename="danh-sach-don-thue-admin.csv"
        description={t("orders.description")}
        emptyState={t("orders.emptyState")}
        fetchData={getAdminOrders}
        getRowId={(order) => order.orderId}
        initialFilterParams={{ sort: DEFAULT_RENTAL_SORT }}
        initialPageSize={20}
        onRowDoubleClick={handleOpenDetail}
        pageSizeOptions={[10, 20, 50, 100]}
        renderFilters={({ filters, setFilters }) => (
          <>
          <select
            aria-label={t("orders.filterStatusAria")}
            className="h-10 w-full cursor-pointer rounded border border-input bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary sm:w-60"
            onChange={(event) => {
              setFilters({
                ...filters,
                status: event.target.value || undefined,
              });
            }}
            value={filters.status ?? ""}
          >
            <option value="">{t("orders.allOrderStatuses")}</option>
            {ORDER_STATUS_KEYS.map((value) => (
              <option key={value} value={value}>
                {t(`orders.statuses.${value}`)}
              </option>
            ))}
          </select>
          <OrderSortSelect
            onValueChange={(sort) => setFilters({ ...filters, sort })}
            value={filters.sort ?? DEFAULT_RENTAL_SORT}
          />
          </>
        )}
        renderRowActions={(order) => (
          <Button
            aria-label={t("orders.viewDetailAria", {
              code: order.orderCode || order.orderId,
            })}
            onClick={() => void handleOpenDetail(order)}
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
        searchDebounceMs={300}
        searchPlaceholder={t("orders.searchPlaceholder")}
        title={t("orders.title")}
      />

      <AdminOrderDetailDrawer
        error={detailError}
        isLoading={isLoadingDetail}
        onClose={handleCloseDetail}
        onRefresh={handleRefreshDetail}
        order={orderDetail}
        selectedOrder={selectedOrder}
      />
    </div>
  );
}
