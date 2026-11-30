"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { DataTable } from "@/components/data-table";
import { ErrorState } from "@/components/error-state";
import { Button } from "@/components/ui/button";
import { OrderSortSelect } from "@/components/orders/order-sort-select";
import { getIntlLocale } from "@/i18n/locales";
import { DEFAULT_RENTAL_SORT } from "@/lib/validations/rental-sort";
import { useOwnOrdersController } from "@/hooks/use-own-orders-controller";
import {
  acceptSupplierOrder,
  getSupplierOrder,
  getSupplierOrders,
  rejectSupplierOrder,
} from "@/services/supplier-orders-service";
import type {
  SupplierOrderItem,
  SupplierOrdersFilters,
  SupplierOrderSummary,
} from "@/types/supplier-orders";
import { isOrderPendingSupplierConfirmation } from "@/utils/supplier-orders";
import { OrderDecisionDialog } from "./order-decision-dialog";
import { OrderDetailDrawer } from "./order-detail-drawer";
import { createOrderColumns } from "./order-table-columns";
import { SupplierHandoverDrawer } from "./supplier-handover-drawer";

const ORDER_STATUS_OPTIONS = [
  { value: "PENDING_PAYMENT", key: "orders.statuses.PENDINGPAYMENT" as const },
  { value: "PAID", key: "orders.statuses.PAID" as const },
  { value: "AWAITING_HANDOVER", key: "orders.statuses.AWAITINGHANDOVER" as const },
  { value: "IN_RENTAL", key: "orders.statuses.INRENTAL" as const },
  { value: "PENDING_SETTLEMENT", key: "orders.statuses.PENDINGSETTLEMENT" as const },
  { value: "COMPLETED", key: "orders.statuses.COMPLETED" as const },
  { value: "REJECTED", key: "orders.statuses.REJECTED" as const },
  { value: "EXPIRED", key: "orders.statuses.EXPIRED" as const },
  { value: "CANCELLED", key: "orders.statuses.CANCELLED" as const },
] as const;

export function OrdersManagementTable({ userId }: { userId: string }) {
  const t = useTranslations("own");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const columns = useMemo(
    () => createOrderColumns((key) => t(key as never), intlLocale),
    [t, intlLocale],
  );
  const listRefreshRef = useRef<(() => void) | null>(null);
  const onRefreshReady = useCallback((refresh: () => void) => {
    listRefreshRef.current = refresh;
  }, []);

  const [tableHandoverItems, setTableHandoverItems] = useState<SupplierOrderItem[]>([]);
  const [tableHandoverSubOrderId, setTableHandoverSubOrderId] = useState<string | null>(null);
  const [tableHandoverSubOrderCode, setTableHandoverSubOrderCode] = useState<string | null>(null);
  const [tableHandoverRecipient, setTableHandoverRecipient] = useState<{
    name: string | null;
    phone: string | null;
  }>({ name: null, phone: null });
  const [isTableHandoverOpen, setIsTableHandoverOpen] = useState(false);

  const handleOpenHandoverFromRow = async (order: SupplierOrderSummary) => {
    try {
      const res = await getSupplierOrder(order.subOrderId);
      if (res.success && res.data.items?.length) {
        setTableHandoverItems(res.data.items);
        setTableHandoverSubOrderId(order.subOrderId);
        setTableHandoverSubOrderCode(order.subOrderCode || order.subOrderId);
        setTableHandoverRecipient({
          name: res.data.delivery?.recipientName ?? null,
          phone: res.data.delivery?.recipientPhone ?? null,
        });
        setIsTableHandoverOpen(true);
      } else {
        toast.error(t("orders.table.toastHandoverLoadError"));
      }
    } catch {
      toast.error(t("orders.table.toastOrderLoadError"));
    }
  };

  const controller = useOwnOrdersController({
    userId,
    fetchOrder: getSupplierOrder,
    acceptOrder: acceptSupplierOrder,
    rejectOrder: rejectSupplierOrder,
    onChanged: () => listRefreshRef.current?.(),
  });
  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden">
      <DataTable<SupplierOrderSummary, SupplierOrdersFilters>
        bodyClassName="min-h-[260px]"
        className="h-full"
        columns={columns}
        description={t("orders.table.description")}
        emptyState={t("orders.table.emptyState")}
        errorState={(error, retry) => (
          <ErrorState
            action={<Button onClick={retry} type="button" variant="secondary">{t("common.retry")}</Button>}
            className="min-h-0"
            description={error.message}
            title={t("orders.table.loadErrorTitle")}
          />
        )}
        fetchData={getSupplierOrders}
        getRowId={(order) => order.subOrderId}
        initialFilterParams={{ sort: DEFAULT_RENTAL_SORT }}
        initialPageSize={20}
        onRowDoubleClick={controller.openOrder}
        pageSizeOptions={[10, 20, 50, 100]}
        renderFilters={({ filters, setFilters, refresh }) => (
          <>
            <OrdersAutoRefresh
              onRefreshReady={onRefreshReady}
              paused={Boolean(controller.action || controller.isSubmitting)}
              refresh={refresh}
            />
            <select
              aria-label={t("orders.table.filterStatusAria")}
              className="h-10 w-full cursor-pointer rounded border border-input bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary sm:w-56"
              onChange={(event) => {
                const status = ORDER_STATUS_OPTIONS.find((opt) => opt.value === event.target.value)?.value as SupplierOrdersFilters["status"];
                setFilters({ ...filters, status });
              }}
              value={filters.status ?? ""}
            >
              <option value="">{t("orders.table.allStatuses")}</option>
              {ORDER_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.key)}
                </option>
              ))}
            </select>
            <OrderSortSelect
              onValueChange={(sort) => setFilters({ ...filters, sort })}
              value={filters.sort ?? DEFAULT_RENTAL_SORT}
            />
          </>
        )}
        renderRowActions={(order) => {
          const isPending = isOrderPendingSupplierConfirmation(order.status);
          const isRowLoading =
            controller.isLoading &&
            controller.selectedOrder?.subOrderId === order.subOrderId &&
            !controller.isDrawerOpen;
          const orderCode = order.subOrderCode || order.subOrderId;

          return (
            <div className="flex justify-end gap-1">
              {isPending && (
                <>
                  <Button
                    aria-label={t("orders.table.actions.acceptAria", { code: orderCode })}
                    disabled={controller.isSubmitting || controller.isLoading}
                    onClick={(event) => {
                      event.stopPropagation();
                      void controller.openQuickDecision(order, "accept");
                    }}
                    size="sm"
                    title={t("orders.table.actions.acceptTitle")}
                    type="button"
                    variant="default"
                  >
                    {isRowLoading && controller.action === "accept"
                      ? t("orders.table.actions.accepting")
                      : t("orders.table.actions.accept")}
                  </Button>
                  <Button
                    aria-label={t("orders.table.actions.rejectAria", { code: orderCode })}
                    disabled={controller.isSubmitting || controller.isLoading}
                    onClick={(event) => {
                      event.stopPropagation();
                      void controller.openQuickDecision(order, "reject");
                    }}
                    size="sm"
                    title={t("orders.table.actions.rejectTitle")}
                    type="button"
                    variant="default"
                  >
                    {isRowLoading && controller.action === "reject"
                      ? t("orders.table.actions.rejecting")
                      : t("orders.table.actions.reject")}
                  </Button>
                </>
              )}
              {order.status === "AWAITING_HANDOVER" && (
                <Button
                  aria-label={t("orders.table.actions.handoverAria", { code: orderCode })}
                  disabled={controller.isSubmitting}
                  onClick={(event) => {
                    event.stopPropagation();
                    void handleOpenHandoverFromRow(order);
                  }}
                  size="sm"
                  title={t("orders.table.actions.handoverTitle")}
                  type="button"
                  variant="default"
                >
                  {t("orders.table.actions.handover")}
                </Button>
              )}
              <Button
                aria-label={t("orders.table.actions.detailAria", { code: orderCode })}
                disabled={controller.isSubmitting}
                onClick={(event) => {
                  event.stopPropagation();
                  controller.openOrder(order);
                }}
                size="sm"
                title={t("orders.table.actions.detailTitle")}
                type="button"
                variant="default"
              >
                {t("common.details")}
              </Button>
            </div>
          );
        }}
        showCsvExport={false}
        showSearch={false}
        title={t("orders.table.title")}
      />

      <OrderDetailDrawer
        canDecide={controller.canDecide}
        disabledReason={controller.decisionState?.reason}
        error={controller.detailError}
        isLoading={controller.isLoading}
        isRefreshing={controller.isRefreshing}
        isSubmitting={controller.isSubmitting}
        onAccept={() => controller.openDecision("accept")}
        onClose={controller.closeOrder}
        onRefresh={controller.refreshOrder}
        onReject={() => controller.openDecision("reject")}
        order={controller.order}
        refreshError={controller.refreshError}
        selectedOrder={controller.isDrawerOpen ? controller.selectedOrder : null}
      />

      {controller.action && controller.order ? (
        <OrderDecisionDialog
          action={controller.action}
          canDecide={controller.canDecide}
          disabledReason={controller.decisionState?.reason || controller.detailError}
          error={controller.decisionError}
          isSubmitting={controller.isSubmitting}
          key={`${controller.order.subOrderId}:${controller.action}`}
          onClose={controller.closeDecision}
          onSubmit={controller.submitDecision}
          orderCode={controller.order.subOrderCode || controller.order.subOrderId}
        />
      ) : null}

      {isTableHandoverOpen && tableHandoverItems.length > 0 ? (
        <SupplierHandoverDrawer
          defaultRecipientName={tableHandoverRecipient.name}
          defaultRecipientPhone={tableHandoverRecipient.phone}
          items={tableHandoverItems}
          key={tableHandoverSubOrderId ?? tableHandoverSubOrderCode ?? "table-handover"}
          onOpenChange={(op) => {
            setIsTableHandoverOpen(op);
            if (!op) {
              setTableHandoverItems([]);
              setTableHandoverSubOrderId(null);
              setTableHandoverSubOrderCode(null);
              setTableHandoverRecipient({ name: null, phone: null });
            }
          }}
          onSuccess={() => {
            listRefreshRef.current?.();
            controller.refreshOrder();
          }}
          open={isTableHandoverOpen}
          subOrderCode={tableHandoverSubOrderCode}
          subOrderId={tableHandoverSubOrderId}
        />
      ) : null}
    </div>
  );
}

function OrdersAutoRefresh({ onRefreshReady, paused, refresh }: {
  onRefreshReady: (refresh: () => void) => void;
  paused: boolean;
  refresh: () => void;
}) {
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
    onRefreshReady(refresh);
  }, [onRefreshReady, refresh]);
  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refreshRef.current();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [paused]);
  return null;
}
