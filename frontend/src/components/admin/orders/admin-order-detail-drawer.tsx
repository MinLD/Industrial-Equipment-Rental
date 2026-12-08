"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  Building2,
  CalendarDays,
  History,
  Mail,
  Phone,
  RefreshCw,
  Truck,
  User,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  getOrderEntitiesDetailsAction,
  type ResolvedOrderEntities,
} from "@/services/actions/admin-financial-details-actions";
import { FormDrawer } from "@/components/forms/form-drawer";
import { ClickToCopy } from "@/components/ui/click-to-copy";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import type {
  AdminOrderDetail,
  AdminOrderItem,
  AdminOrderSummary,
  AdminSubOrder,
} from "@/types/admin-orders";
import {
  formatAdminCurrency,
  formatAdminDateTime,
} from "@/components/admin/admin-format";
import { OrderStatusBadge } from "@/components/own/orders/order-status-badge";

const ACTION_KEYS = new Set([
  "createorder",
  "cancelorder",
  "cancellation",
  "paid",
  "acceptorder",
  "accept",
  "rejectorder",
  "reject",
  "handover",
  "acknowledgereceipt",
  "cancelnotdelivered",
  "returns",
  "return",
  "deductions",
  "responddeduction",
  "resolvedispute",
]);

const UNIT_STATUS_KEYS = new Set([
  "ASSIGNED",
  "RELEASED",
  "HANDED_OVER",
  "RETURNED_NORMAL",
  "RETURNED_DAMAGED",
]);

function InfoRow({ label, value }: { label: string; value?: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] items-start gap-4 py-1.5 text-sm sm:grid-cols-[200px_minmax(0,1fr)]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-right font-medium text-foreground">
        {value || "—"}
      </dd>
    </div>
  );
}

export function AdminOrderDetailDrawer({
  selectedOrder,
  order,
  isLoading,
  error,
  onClose,
  onRefresh,
}: {
  selectedOrder: AdminOrderSummary | null;
  order: AdminOrderDetail | null;
  isLoading: boolean;
  error: string | null;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const [activeTab, setActiveTab] = useState<"overview" | "sub-orders" | "history">("overview");
  const [entities, setEntities] = useState<ResolvedOrderEntities | null>(null);

  const formatDate = (value: string | null | undefined, withTime = true) =>
    formatAdminDateTime(value, locale, { withTime, useHoChiMinhTimeZone: true });

  const formatActionLabel = (action?: string | null): string => {
    if (!action) return t("orders.actions.default");
    const key = action.toLowerCase().replace(/[\s_-]/g, "");
    if (ACTION_KEYS.has(key)) {
      return t(`orders.actions.${key}`);
    }
    return action;
  };

  const formatActorRole = (role?: string | null): string => {
    if (!role) return t("orders.actorRoles.systemDefault");
    const upper = role.toUpperCase();
    if (upper === "RENTER" || upper === "SUPPLIER" || upper === "ADMIN" || upper === "SYSTEM") {
      return t(`orders.actorRoles.${upper}`);
    }
    return role;
  };

  const translateReason = (reason?: string | null): string => {
    if (!reason) return "";
    const lower = reason.toLowerCase();
    if (lower.includes("cancelled by renter before payment") || lower.includes("cancel by renter")) {
      return t("orders.reasons.cancelledByRenter");
    }
    if (lower.includes("checkout payable order")) {
      return t("orders.reasons.checkoutPayable");
    }
    if (lower.includes("payment expired") || lower.includes("expired")) {
      return t("orders.reasons.paymentExpired");
    }
    if (lower.includes("timeout")) {
      return t("orders.reasons.timeout");
    }
    return reason;
  };

  const formatUnitStatus = (status?: string | null): string => {
    if (!status) return "—";
    const upper = status.toUpperCase();
    if (UNIT_STATUS_KEYS.has(upper)) {
      return t(`orders.unitStatuses.${upper}`);
    }
    return status;
  };

  const formatPaymentState = (state?: string | null): {
    label: string;
    variant: "warning" | "destructive" | "success" | "muted";
  } => {
    if (!state) return { label: t("orders.paymentStates.unpaid"), variant: "muted" };
    const upper = state.toUpperCase();
    if (upper === "EXPIRED") return { label: t("orders.paymentStates.EXPIRED"), variant: "destructive" };
    if (upper === "PENDING") return { label: t("orders.paymentStates.PENDING"), variant: "warning" };
    if (upper === "PAID") return { label: t("orders.paymentStates.PAID"), variant: "success" };
    if (upper === "LATE_PAYMENT_REFUND") return { label: t("orders.paymentStates.LATE_PAYMENT_REFUND"), variant: "warning" };
    return { label: state, variant: "muted" };
  };

  useEffect(() => {
    if (!order) return;

    let isMounted = true;
    const supplierIds = order.subOrders?.map((s) => s.supplierId) || [];

    void getOrderEntitiesDetailsAction({
      renterId: order.renterId,
      supplierIds,
    }).then((res) => {
      if (isMounted) {
        setEntities(res.success ? res.data : null);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [order]);

  const handleClose = () => {
    setEntities(null);
    onClose();
  };

  return (
    <FormDrawer
      activeTab={activeTab}
      className="detail-view sm:max-w-2xl"
      description={
        selectedOrder?.orderCode ||
        selectedOrder?.orderId ||
        t("orders.drawer.fallbackDesc")
      }
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <Button
            disabled={isLoading}
            onClick={onRefresh}
            size="sm"
            type="button"
            variant="secondary"
          >
            <RefreshCw className={isLoading ? "size-4 animate-spin" : "size-4"} />
            {t("common.reload")}
          </Button>
          <Button onClick={handleClose} size="sm" type="button" variant="secondary">
            {t("common.close")}
          </Button>
        </div>
      }
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
      onTabChange={(tab) => setActiveTab(tab as typeof activeTab)}
      open={Boolean(selectedOrder)}
      tabs={[
        { label: t("orders.drawer.tabOverview"), value: "overview" },
        {
          label: t("orders.drawer.tabSubOrders", {
            count: order?.subOrders?.length ?? 0,
          }),
          value: "sub-orders",
        },
        {
          label: t("orders.drawer.tabHistory", {
            count: order?.history?.length ?? 0,
          }),
          value: "history",
        },
      ]}
      title={t("orders.drawer.title")}
    >
      {isLoading ? (
        <div className="space-y-4 p-4">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : error ? (
        <div className="space-y-3 rounded-lg border border-error/20 bg-error/5 p-4 text-sm text-error">
          <p>{error}</p>
          <Button onClick={onRefresh} size="sm" variant="secondary">
            {t("common.retry")}
          </Button>
        </div>
      ) : order ? (
        <div className="space-y-6 pt-1">
          {activeTab === "overview" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-border/60 bg-muted/30 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-sm font-bold text-foreground">
                        {order.orderCode || order.orderId}
                      </h3>
                      <ClickToCopy text={order.orderCode || order.orderId} display="" />
                    </div>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {t("orders.drawer.orderedAt", {
                        date: formatDate(order.createdAt),
                      })}
                    </p>
                  </div>
                  <OrderStatusBadge status={order.status} />
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-border/50 pt-3">
                  <span className="text-sm text-muted-foreground">
                    {t("orders.drawer.totalPayment")}
                  </span>
                  <span className="text-base font-bold text-primary">
                    {formatAdminCurrency(order.totalAmount, order.currency, locale)}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5 px-1">
                <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                  {t("orders.drawer.orderDetailsSection")}
                </h4>
                <dl className="space-y-1.5 text-sm">
                  <InfoRow
                    label={t("orders.drawer.paymentState")}
                    value={
                      <Badge variant={formatPaymentState(order.paymentState).variant}>
                        {formatPaymentState(order.paymentState).label}
                      </Badge>
                    }
                  />
                  {order.paidAt ? (
                    <InfoRow
                      label={t("orders.drawer.paidAt")}
                      value={formatDate(order.paidAt)}
                    />
                  ) : null}
                  <InfoRow
                    label={t("orders.drawer.paymentDeadline")}
                    value={formatDate(order.paymentDeadline)}
                  />
                  <InfoRow
                    label={t("orders.drawer.recipientName")}
                    value={order.delivery?.recipientName}
                  />
                  <InfoRow
                    label={t("orders.drawer.recipientPhone")}
                    value={
                      order.delivery?.recipientPhone ? (
                        <ClickToCopy text={order.delivery.recipientPhone} />
                      ) : (
                        "—"
                      )
                    }
                  />
                  {order.delivery?.address ? (
                    <div className="flex flex-col gap-1 pt-1 border-t border-border/40">
                      <span className="text-muted-foreground text-sm">
                        {t("orders.drawer.deliveryAddress")}
                      </span>
                      <p className="font-medium text-foreground leading-relaxed break-words bg-background p-2 rounded border border-border/40 text-sm">
                        {order.delivery.address}
                      </p>
                    </div>
                  ) : null}
                  {order.delivery?.note ? (
                    <InfoRow
                      label={t("orders.drawer.deliveryNote")}
                      value={order.delivery?.note}
                    />
                  ) : null}
                  {order.refundAccount ? (
                    <InfoRow
                      label={t("orders.drawer.refundAccount")}
                      value={
                        <span>
                          {order.refundAccount.bankCode} · {order.refundAccount.maskedAccountNumber} ({order.refundAccount.accountHolderName})
                        </span>
                      }
                    />
                  ) : null}
                </dl>
              </div>

              <div className="space-y-2 px-1 pt-3 border-t border-border/50">
                <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                  {t("orders.drawer.costSection")}
                </h4>
                <dl className="space-y-1.5 text-sm">
                  <InfoRow
                    label={t("orders.drawer.rentalFee")}
                    value={formatAdminCurrency(order.totalRentalAmount, order.currency, locale)}
                  />
                  <InfoRow
                    label={t("orders.drawer.depositFee")}
                    value={formatAdminCurrency(order.totalDepositAmount, order.currency, locale)}
                  />
                </dl>
              </div>

              {order.renterId ? (
                <div className="rounded-xl border border-border/60 bg-muted/30 p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <User className="size-3.5 text-primary" />
                    <span>{t("orders.drawer.renterSection")}</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <Avatar className="size-10 shrink-0 rounded-full border border-border shadow-xs">
                      {entities?.renter?.avatarUrl ? (
                        <AvatarImage alt={entities.renter.name} src={entities.renter.avatarUrl ?? undefined} />
                      ) : null}
                      <AvatarFallback className="rounded-full bg-hover-accent text-sm font-bold text-primary">
                        {entities?.renter?.name?.slice(0, 2).toUpperCase() || <User className="size-4" />}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1 space-y-1 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-bold text-foreground text-sm">
                          {entities?.renter?.name || t("common.renterFallback")}
                        </h4>
                        <ClickToCopy
                          className="text-sm text-muted-foreground"
                          display={order.renterId.slice(0, 8) + "..."}
                          text={order.renterId}
                        />
                      </div>
                      {entities?.renter?.phoneNumber ? (
                        <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                          <Phone className="size-3 text-primary shrink-0" />
                          <a
                            className="font-medium text-foreground hover:text-primary hover:underline"
                            href={`tel:${entities.renter.phoneNumber}`}
                          >
                            {entities.renter.phoneNumber}
                          </a>
                        </div>
                      ) : null}
                      {entities?.renter?.email ? (
                        <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                          <Mail className="size-3 text-primary shrink-0" />
                          <a
                            className="hover:text-primary hover:underline break-all"
                            href={`mailto:${entities.renter.email}`}
                          >
                            {entities.renter.email}
                          </a>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="space-y-2 px-1 pt-3 border-t border-border/50">
                <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                  {t("orders.drawer.reconciliationSection")}
                </h4>
                <dl className="space-y-1 text-sm">
                  <InfoRow
                    label={t("orders.drawer.invoiceRef")}
                    value={<span className="text-muted-foreground select-all break-all">{order.invoiceRef || "—"}</span>}
                  />
                  <InfoRow
                    label={t("orders.drawer.orderId")}
                    value={<span className="text-muted-foreground select-all break-all">{order.orderId}</span>}
                  />
                </dl>
              </div>
            </div>
          )}

          {activeTab === "sub-orders" && (
            <div className="space-y-6">
              {order.subOrders?.length ? (
                order.subOrders.map((subOrder: AdminSubOrder) => (
                  <div key={subOrder.subOrderId} className="rounded-xl border border-border bg-card p-4 space-y-4">
                    <div className="flex flex-col gap-2 border-b border-border pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <Truck className="size-4 text-primary" />
                          <h4 className="font-bold text-sm text-foreground flex items-center gap-1">
                            <span>{t("orders.drawer.subOrderPrefix")}</span>
                            <ClickToCopy text={subOrder.subOrderCode || subOrder.subOrderId} />
                          </h4>
                        </div>
                        <OrderStatusBadge status={subOrder.status} />
                      </div>

                      <div className="mt-1 flex items-start gap-2.5 rounded-lg border border-border/50 bg-background p-2.5">
                        <Avatar className="size-8 shrink-0 rounded-lg border border-border">
                          {entities?.suppliersMap?.[subOrder.supplierId]?.logoUrl ? (
                            <AvatarImage
                              alt={entities.suppliersMap[subOrder.supplierId].name}
                              src={entities.suppliersMap[subOrder.supplierId].logoUrl ?? undefined}
                            />
                          ) : null}
                          <AvatarFallback className="rounded-lg bg-hover-accent text-sm font-bold text-primary">
                            {entities?.suppliersMap?.[subOrder.supplierId]?.name?.slice(0, 2).toUpperCase() || (
                              <Building2 className="size-3.5" />
                            )}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1 space-y-0.5 text-sm">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-foreground truncate">
                              {entities?.suppliersMap?.[subOrder.supplierId]?.name ||
                                t("common.supplierFallback")}
                            </span>
                            <ClickToCopy
                              className="text-sm text-muted-foreground shrink-0"
                              display={subOrder.supplierId.slice(0, 8) + "..."}
                              text={subOrder.supplierId}
                            />
                          </div>
                          {entities?.suppliersMap?.[subOrder.supplierId]?.contactPhone ||
                          entities?.suppliersMap?.[subOrder.supplierId]?.contactEmail ? (
                            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
                              {entities.suppliersMap[subOrder.supplierId].contactPhone ? (
                                <a
                                  className="inline-flex items-center gap-1 hover:text-primary hover:underline text-foreground"
                                  href={`tel:${entities.suppliersMap[subOrder.supplierId].contactPhone}`}
                                >
                                  <Phone className="size-2.5 text-primary" />
                                  <span>{entities.suppliersMap[subOrder.supplierId].contactPhone}</span>
                                </a>
                              ) : null}
                              {entities.suppliersMap[subOrder.supplierId].contactEmail ? (
                                <a
                                  className="inline-flex items-center gap-1 hover:text-primary hover:underline"
                                  href={`mailto:${entities.suppliersMap[subOrder.supplierId].contactEmail}`}
                                >
                                  <Mail className="size-2.5 text-primary shrink-0" />
                                  <span className="break-all">
                                    {entities.suppliersMap[subOrder.supplierId].contactEmail}
                                  </span>
                                </a>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {subOrder.items?.map((item: AdminOrderItem) => {
                        const isDifferentStatus = item.status?.toUpperCase() !== subOrder.status?.toUpperCase();
                        return (
                          <div key={item.rentalItemId} className="rounded-lg bg-muted/40 p-3 space-y-2">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <h5 className="font-semibold text-sm text-foreground">
                                {item.name || t("common.rentalEquipmentFallback")}
                              </h5>
                              {isDifferentStatus ? <OrderStatusBadge status={item.status} /> : null}
                            </div>
                            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                              <CalendarDays className="size-3.5 shrink-0" />
                              {t("orders.drawer.rentalPeriod", {
                                start: formatDate(item.startDate, false),
                                end: formatDate(item.endDate, false),
                                days: item.rentalDays,
                                quantity: item.quantity,
                              })}
                            </p>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-sm pt-1 border-t border-border/40">
                              <span className="text-muted-foreground">
                                {t("orders.drawer.dailyRateLabel")}{" "}
                                <strong className="text-foreground">
                                  {t("orders.drawer.perDay", {
                                    rate: formatAdminCurrency(item.dailyRate, order.currency, locale),
                                  })}
                                </strong>
                              </span>
                              <span>
                                {t("orders.drawer.rentalAmountLabel")}{" "}
                                <strong className="text-primary">
                                  {formatAdminCurrency(item.rentalAmount, order.currency, locale)}
                                </strong>
                              </span>
                              {item.depositAmount > 0 ? (
                                <span className="text-muted-foreground">
                                  {t("orders.drawer.depositAmountLabel")}{" "}
                                  <strong className="text-foreground">
                                    {formatAdminCurrency(item.depositAmount, order.currency, locale)}
                                  </strong>
                                </span>
                              ) : null}
                            </div>

                            {item.units?.length ? (
                              <div className="pt-1.5">
                                <p className="text-sm font-semibold text-muted-foreground mb-1">
                                  {t("orders.drawer.assignedUnits", {
                                    count: item.units.length,
                                  })}
                                </p>
                                <div className="space-y-1">
                                  {item.units.map((unit) => (
                                    <div key={unit.assignmentId} className="flex items-center justify-between text-sm bg-background px-2.5 py-1 rounded border border-border/60">
                                      <span className="text-foreground">{unit.assetId}</span>
                                      <span className="font-medium text-emerald-600 dark:text-emerald-400">{formatUnitStatus(unit.status)}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex justify-between border-t border-border pt-2 text-sm font-bold">
                      <span>{t("orders.drawer.subOrderTotal")}</span>
                      <span className="text-primary">
                        {formatAdminCurrency(subOrder.totalAmount, order.currency, locale)}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground text-center py-8">
                  {t("orders.drawer.noSubOrders")}
                </p>
              )}
            </div>
          )}

          {activeTab === "history" && (
            <div className="space-y-5">
              <h4 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                <History className="size-4 text-primary" />
                {t("orders.drawer.historyHeading", {
                  count: order.history?.length ?? 0,
                })}
              </h4>
              {order.history?.length ? (
                <div className="relative pl-6 space-y-6 border-l-2 border-primary/20 ml-2">
                  {order.history.map((record, index) => (
                    <div key={index} className="relative group">
                      <div className="absolute -left-[31px] top-1 size-2.5 rounded-full bg-primary ring-4 ring-background" />

                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-sm text-foreground">
                            {formatActionLabel(record.action)}
                          </span>
                          <span className="text-sm text-muted-foreground">
                            {formatDate(record.occurredAt)}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 text-sm">
                          {record.fromState ? (
                            <OrderStatusBadge status={record.fromState} />
                          ) : (
                            <span className="text-muted-foreground font-medium">
                              {t("orders.drawer.initialState")}
                            </span>
                          )}
                          <span className="text-muted-foreground">→</span>
                          <OrderStatusBadge status={record.toState} />
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                          <span>
                            {t("orders.drawer.actorRoleLabel")}{" "}
                            <strong className="font-medium text-foreground">
                              {formatActorRole(record.actorRole)}
                            </strong>
                          </span>
                          {record.reason ? (
                            <span>
                              {t("orders.drawer.reasonLabel")}{" "}
                              <span className="font-medium text-foreground">
                                {translateReason(record.reason)}
                              </span>
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-8">
                  {t("orders.drawer.noHistory")}
                </p>
              )}
            </div>
          )}
        </div>
      ) : null}
    </FormDrawer>
  );
}
