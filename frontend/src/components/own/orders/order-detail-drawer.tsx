"use client";

import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  AlertTriangle,
  ArrowDownLeft,
  CheckCircle2,
  Clock,
  FileCheck,
  MapPin,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from "lucide-react";

import { FormDrawer } from "@/components/forms/form-drawer";
import { EmptyState } from "@/components/empty-state";
import { ClickToCopy } from "@/components/ui/click-to-copy";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MediaThumbnailList } from "@/components/media/media-thumbnail-list";
import { getIntlLocale } from "@/i18n/locales";
import type { ReturnRequestResponse } from "@/types/rental-returns";
import type {
  SupplierOrderDetail,
  SupplierOrderItem,
  SupplierOrderSummary,
} from "@/types/supplier-orders";
import {
  formatReturnRequestStatus,
  normalizeEnumKey,
} from "@/utils/rental-returns";
import {
  calculateSupplierEarnings,
  isOrderPendingSupplierConfirmation,
} from "@/utils/supplier-orders";
import { getDeductionTimeRemaining } from "@/utils/rental-deductions";
import { SupplierDeductionDialog } from "./supplier-deduction-dialog";
import { SupplierHandoverDrawer } from "./supplier-handover-drawer";
import { SupplierUnitEvidence } from "./supplier-unit-evidence";
import { SupplierReturnDialog } from "./supplier-return-dialog";
import { ReviewAction } from "@/components/reviews/review-action";

const RETURN_REQUEST_STATUS_KEYS = {
  PENDINGSUPPLIERCONFIRMATION: "orders.detailDrawer.returnRequestStatus.PENDINGSUPPLIERCONFIRMATION",
  DISPUTED: "orders.detailDrawer.returnRequestStatus.DISPUTED",
  CONFIRMED: "orders.detailDrawer.returnRequestStatus.CONFIRMED",
  REJECTED: "orders.detailDrawer.returnRequestStatus.REJECTED",
  RESOLVED: "orders.detailDrawer.returnRequestStatus.RESOLVED",
} as const;

const UNIT_CONDITION_KEYS = {
  NORMAL: "orders.detailDrawer.unitCondition.NORMAL",
  DAMAGED: "orders.detailDrawer.unitCondition.DAMAGED",
} as const;

const RETURN_DECISION_KEYS = {
  CONFIRMRECEIVED: "orders.detailDrawer.returnDecision.CONFIRMRECEIVED",
  REJECTREQUEST: "orders.detailDrawer.returnDecision.REJECTREQUEST",
} as const;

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

interface DrawerHandoverUnit {
  assignmentId?: string;
  mediaIds?: string[] | null;
}

interface DrawerHandover {
  actualHandoverAt?: string | null;
  note?: string | null;
  renterAcknowledgedAt?: string | null;
  actualRecipientName?: string | null;
  actualRecipientPhone?: string | null;
  mediaIds?: string[] | null;
  units?: DrawerHandoverUnit[] | null;
}

interface DrawerReturnUnit {
  rentalUnitAssignmentId?: string | null;
  assignmentId?: string | null;
  condition?: string | null;
  description?: string | null;
  mediaIds?: string[] | null;
}

interface DrawerReturnRecord {
  returnRecordId?: string | null;
  submittedAt?: string | null;
  note?: string | null;
  units?: DrawerReturnUnit[] | null;
}

function formatDate(value: string | null | undefined, intlLocale: string, withTime = false) {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T00:00:00+07:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(intlLocale, {
    dateStyle: "short",
    ...(withTime ? { timeStyle: "short" as const } : {}),
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

function InfoRow({ label, value }: { label: string; value?: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] items-start gap-4 py-1.5 text-sm leading-6 sm:grid-cols-[200px_minmax(0,1fr)]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-right font-medium text-foreground">
        {value || "—"}
      </dd>
    </div>
  );
}

function MoneyRow({ label, value, description }: { label: string; value: ReactNode; description?: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1 py-3 text-sm leading-6">
      <dt className="min-w-0 text-muted-foreground">{label}</dt>
      <dd className="whitespace-nowrap text-right font-semibold text-foreground">{value}</dd>
      {description && <dd className="col-span-2 text-sm leading-6 text-muted-foreground">{description}</dd>}
    </div>
  );
}

function hasUnitHandover(unit: NonNullable<SupplierOrderItem["units"]>[number]) {
  return Boolean(
    unit.handoverMediaIds?.length ||
    unit.handoverCondition ||
    ["HANDEDOVER", "RETURNEDNORMAL", "RETURNEDDAMAGED"].includes(normalizeEnumKey(unit.status)),
  );
}

export function OrderDetailDrawer({
  selectedOrder,
  order,
  isLoading,
  isRefreshing = false,
  error,
  refreshError = null,
  canDecide,
  disabledReason,
  isSubmitting,
  onChanged,
  onClose,
  onRefresh,
  onAccept,
  onReject,
}: {
  selectedOrder: SupplierOrderSummary | null;
  order: SupplierOrderDetail | null;
  isLoading: boolean;
  isRefreshing?: boolean;
  error: string | null;
  refreshError?: string | null;
  canDecide: boolean;
  disabledReason?: string | null;
  isSubmitting: boolean;
  onChanged: () => void;
  onClose: () => void;
  onRefresh: () => void | Promise<void>;
  onAccept: () => void;
  onReject: () => void;
}) {
  const t = useTranslations("own");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const [activeTab, setActiveTab] = useState<"overview" | "items" | "returns" | "settlement">("overview");

  const getReturnRequestStatusLabel = (status?: string | null) => {
    const key = RETURN_REQUEST_STATUS_KEYS[normalizeEnumKey(status) as keyof typeof RETURN_REQUEST_STATUS_KEYS];
    return key ? t(key) : (status || "—");
  };

  const getUnitConditionLabel = (condition?: string | null) => {
    const key = UNIT_CONDITION_KEYS[normalizeEnumKey(condition) as keyof typeof UNIT_CONDITION_KEYS];
    return key ? t(key) : (condition || "—");
  };

  const getReturnDecisionLabel = (decision?: string | null) => {
    const key = RETURN_DECISION_KEYS[normalizeEnumKey(decision) as keyof typeof RETURN_DECISION_KEYS];
    return key ? t(key) : (decision || "—");
  };

  const formatRemainingTime = (deadlineInfo: ReturnType<typeof getDeductionTimeRemaining>) => {
    if (deadlineInfo.isOverdue) {
      return t("orders.detailDrawer.settlement.overdueLabel");
    }
    const days = Math.floor(deadlineInfo.remainingHours / 24);
    const hours = deadlineInfo.remainingHours % 24;
    const minutes = deadlineInfo.remainingMinutes;
    if (days > 0) {
      return t("orders.detailDrawer.settlement.remainingDaysHours", { days, hours });
    }
    if (hours > 0) {
      return t("orders.detailDrawer.settlement.remainingHoursMinutes", { hours, minutes });
    }
    return t("orders.detailDrawer.settlement.remainingMinutes", { minutes });
  };

  // Dialog states
  const [isHandoverOpen, setIsHandoverOpen] = useState(false);

  const [returnItem, setReturnItem] = useState<SupplierOrderItem | null>(null);
  const [isReturnOpen, setIsReturnOpen] = useState(false);

  const [deductionItem, setDeductionItem] = useState<SupplierOrderItem | null>(null);
  const [isDeductionOpen, setIsDeductionOpen] = useState(false);

  // Retain active review item snapshot if an item disappears from data during background refresh
  const [retainedReviewItem, setRetainedReviewItem] = useState<SupplierOrderItem | null>(null);

  const displayItems = useMemo(() => {
    const baseItems = order?.items ?? [];
    if (retainedReviewItem && !baseItems.some((it) => it.rentalItemId === retainedReviewItem.rentalItemId)) {
      return [...baseItems, retainedReviewItem];
    }
    return baseItems;
  }, [order?.items, retainedReviewItem]);

  const pending = isOrderPendingSupplierConfirmation(order?.status);
  const isAwaitingHandover = order?.status === "AWAITING_HANDOVER";
  const totalQuantity = order?.items?.reduce((total, item) => total + item.quantity, 0) ?? 0;
  const handoverItems = displayItems.filter((item) =>
    item.handover?.actualHandoverAt || item.units?.some(hasUnitHandover) || item.status === "COMPLETED",
  );
  const returnItems = order?.items?.filter((item) => item.returnRequests?.length || item.returns?.length) ?? [];
  const returnableItems = returnItems.filter((item) =>
    item.returnRequests?.length &&
    ["IN_RENTAL", "AWAITING_HANDOVER", "PENDING_SETTLEMENT"].includes(item.status) &&
    item.units?.some((unit) => !["RETURNED_NORMAL", "RETURNED_DAMAGED", "RELEASED"].includes(unit.status)),
  );
  const settlementItems = order?.items?.filter((item) =>
    item.settlement && Object.values(item.settlement).some((value) => value != null),
  ) ?? [];

  const totalReturnRequests = order?.items?.reduce(
    (sum, it) => sum + (it.returnRequests?.length ?? 0),
    0,
  ) ?? 0;

  return (
    <>
      <FormDrawer
        activeTab={activeTab}
        bodyClassName="text-sm leading-6 [&_p]:text-sm [&_p]:leading-6 [&_[data-slot=badge]]:text-sm [&_button]:text-sm"
        className="detail-view sm:max-w-3xl [&_[data-slot=sheet-footer]_button]:text-sm"
        description={
          selectedOrder?.subOrderCode ||
          selectedOrder?.subOrderId ||
          t("orders.detailDrawer.defaultDescription")
        }
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Button
              disabled={isLoading || isRefreshing || isSubmitting}
              onClick={onRefresh}
              size="sm"
              type="button"
              variant="secondary"
            >
              <RefreshCw className={isLoading || isRefreshing ? "mr-1.5 size-4 animate-spin" : "mr-1.5 size-4"} />
              {t("common.reload")}
            </Button>

            <div className="flex flex-wrap items-center gap-2">
              {isAwaitingHandover && (
                <Button
                  className="bg-primary text-primary-foreground hover:bg-primary-hover"
                  disabled={isLoading || isSubmitting}
                  onClick={() => setIsHandoverOpen(true)}
                  size="sm"
                  type="button"
                >
                  <FileCheck className="mr-1.5 size-4" />
                  {t("orders.detailDrawer.actions.handover")}
                </Button>
              )}

              {pending && (
                <>
                  <Button
                    className="border-error text-error hover:bg-error/10"
                    disabled={!canDecide || isSubmitting}
                    onClick={onReject}
                    size="sm"
                    type="button"
                    variant="secondary"
                  >
                    <XCircle className="mr-1.5 size-4" /> {t("orders.detailDrawer.actions.reject")}
                  </Button>
                  <Button
                    className="bg-primary text-primary-foreground hover:bg-primary-hover"
                    disabled={!canDecide || isSubmitting}
                    onClick={onAccept}
                    size="sm"
                    type="button"
                  >
                    <CheckCircle2 className="mr-1.5 size-4" /> {t("orders.detailDrawer.actions.accept")}
                  </Button>
                </>
              )}

              {activeTab === "returns" && returnableItems.map((item) => {
                const label = returnableItems.length > 1
                  ? `${t("orders.detailDrawer.returns.recordReturn")} · ${item.name || t("common.rentalEquipment")}`
                  : t("orders.detailDrawer.returns.recordReturn");
                return (
                  <Button
                    aria-label={label}
                    disabled={isLoading || isRefreshing || isSubmitting}
                    key={item.rentalItemId}
                    onClick={() => {
                      setReturnItem(item);
                      setIsReturnOpen(true);
                    }}
                    size="sm"
                    title={label}
                    type="button"
                  >
                    <ArrowDownLeft className="mr-1.5 size-4 shrink-0" />
                    <span className="max-w-40 truncate sm:max-w-64">{label}</span>
                  </Button>
                );
              })}

              <Button
                disabled={isSubmitting}
                onClick={onClose}
                size="sm"
                type="button"
                variant="secondary"
              >
                {t("common.close")}
              </Button>
            </div>
          </div>
        }
        onOpenChange={(open) => {
          if (!open && !isSubmitting) onClose();
        }}
        onTabChange={(tab) => setActiveTab(tab as typeof activeTab)}
        open={Boolean(selectedOrder)}
        tabs={[
          { label: t("orders.detailDrawer.tabs.overview"), value: "overview" },
          { label: t("orders.detailDrawer.tabs.items", { count: totalQuantity }), value: "items" },
          { label: t("orders.detailDrawer.tabs.returns", { count: totalReturnRequests }), value: "returns" },
          { label: t("orders.detailDrawer.tabs.settlement"), value: "settlement" },
        ]}
        title={t("orders.detailDrawer.title")}
      >
        {isLoading && !order ? (
          <div aria-busy="true" className="space-y-4 p-4">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : error && !order ? (
          <div className="space-y-3 rounded-lg border border-error/20 bg-error/5 p-4 text-sm text-error">
            <p>{error}</p>
            <Button disabled={isSubmitting} onClick={onRefresh} size="sm" variant="secondary">
              {t("common.retry")}
            </Button>
          </div>
        ) : order ? (
          <div className="space-y-5 pt-1">
            {refreshError && (
              <div className="flex items-center justify-between rounded-lg border border-warning/30 bg-warning/10 p-2.5 text-sm text-foreground">
                <span>{refreshError}</span>
                <Button
                  disabled={isRefreshing || isSubmitting}
                  onClick={onRefresh}
                  size="sm"
                  type="button"
                  variant="secondary"
                >
                  <RefreshCw className={isRefreshing ? "mr-1 size-3 animate-spin" : "mr-1 size-3"} />
                  {t("common.retry")}
                </Button>
              </div>
            )}
            {pending && !canDecide && disabledReason && (
              <div className="rounded border border-warning/30 bg-warning/10 p-4 text-sm text-warning">
                <p>{disabledReason}</p>
              </div>
            )}

            {/* TAB 1: TỔNG QUAN ĐƠN */}
            {activeTab === "overview" && (
              <div className="space-y-5">
                {/* SLA 24h Approval Alert */}
                {pending && (
                  <div className="rounded-lg border border-warning/30 bg-warning/10 p-3.5 text-sm text-foreground">
                    <div className="flex items-center gap-2 font-semibold">
                      <Clock className="size-4 text-warning" />
                      <span>{t("orders.detailDrawer.sla.title")}</span>
                    </div>
                    <p className="mt-1 leading-relaxed">
                      {t("orders.detailDrawer.sla.bodyPrefix")}{" "}
                      <strong className="text-foreground font-bold">
                        {order.items?.find((i) => i.supplierConfirmationDeadline)?.supplierConfirmationDeadline
                          ? formatDate(order.items.find((i) => i.supplierConfirmationDeadline)!.supplierConfirmationDeadline, intlLocale, true)
                          : t("orders.detailDrawer.sla.fallbackDeadline")}
                      </strong>
                      {t("orders.detailDrawer.sla.bodySuffix")}
                    </p>
                  </div>
                )}

                <dl className="rounded-xl border border-border px-4 py-2">
                  <InfoRow
                    label={t("orders.detailDrawer.header.parentOrder")}
                    value={<ClickToCopy text={order.orderCode} />}
                  />
                  <InfoRow
                    label={t("orders.detailDrawer.overview.createdAt")}
                    value={formatDate(order.createdAt, intlLocale, true)}
                  />
                  <InfoRow
                    label={t("orders.detailDrawer.delivery.paidAt")}
                    value={order.paidAt
                      ? formatDate(order.paidAt, intlLocale, true)
                      : t("orders.detailDrawer.delivery.unpaid")}
                  />
                </dl>

                {/* Thông tin đơn hàng & Giao nhận */}
                <section className="space-y-3 rounded-xl border border-border p-4">
                  <h4 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <MapPin className="size-4 text-primary" />
                    {t("orders.detailDrawer.delivery.sectionTitle")}
                  </h4>
                  <dl className="space-y-1">
                    <InfoRow
                      label={t("orders.detailDrawer.delivery.method")}
                      value={
                        order.delivery?.method === "Pickup" ? (
                          <Badge variant="muted">
                            {t("orders.detailDrawer.delivery.pickupBadge")}
                          </Badge>
                        ) : (
                          <Badge variant="success">
                            {t("orders.detailDrawer.delivery.deliveryBadge")}
                          </Badge>
                        )
                      }
                    />
                    {pending && order.items?.some((i) => i.supplierConfirmationDeadline) && (
                      <InfoRow
                        label={t("orders.detailDrawer.delivery.responseDeadline")}
                        value={
                          <span className="font-semibold text-error">
                            {t("orders.detailDrawer.delivery.max24h", {
                              date: formatDate(
                                order.items.find((i) => i.supplierConfirmationDeadline)!.supplierConfirmationDeadline,
                                intlLocale,
                                true,
                              ),
                            })}
                          </span>
                        }
                      />
                    )}
                    <InfoRow label={t("orders.detailDrawer.delivery.recipientName")} value={order.delivery?.recipientName} />
                    <InfoRow
                      label={t("orders.detailDrawer.delivery.phone")}
                      value={
                        order.delivery?.recipientPhone ? (
                          <ClickToCopy text={order.delivery.recipientPhone} />
                        ) : (
                          "—"
                        )
                      }
                    />
                    <InfoRow
                      label={
                        order.delivery?.method === "Pickup"
                          ? t("orders.detailDrawer.delivery.pickupPoint")
                          : t("orders.detailDrawer.delivery.deliveryAddress")
                      }
                      value={
                        order.delivery?.method === "Pickup"
                          ? (order.items?.[0]?.pickupLocation || t("orders.detailDrawer.delivery.pickupDefaultLocation"))
                          : (order.delivery?.address || "—")
                      }
                    />
                    {order.delivery?.note && (
                      <InfoRow
                        label={t("orders.detailDrawer.delivery.deliveryNote")}
                        value={<span className="italic text-foreground">&quot;{order.delivery.note}&quot;</span>}
                      />
                    )}
                    {order.delivery?.method !== "Pickup" && order.items?.[0]?.pickupLocation && (
                      <InfoRow
                        label={t("orders.detailDrawer.delivery.supplierWarehouse")}
                        value={order.items[0].pickupLocation}
                      />
                    )}
                  </dl>
                </section>

                {/* Toàn bộ giá thuê, thanh toán và thực nhận trình bày cùng một khối. */}
                {(() => {
                  const breakdown = calculateSupplierEarnings(order);

                  return (
                    <section
                      aria-label={t("orders.detailDrawer.overview.financialTitle")}
                      className="overflow-hidden rounded-xl border border-border"
                    >
                      <h3 className="border-b border-border bg-muted/20 px-4 py-3 text-sm font-semibold">
                        {t("orders.detailDrawer.overview.financialTitle")}
                      </h3>
                      <div className="divide-y divide-border px-4">
                        {order.items?.map((item) => (
                          <div className="py-3" key={item.rentalItemId}>
                            <h4 className="break-words text-sm font-semibold">
                              {item.name || t("common.rentalEquipment")}
                            </h4>
                            <p className="mt-1 text-sm leading-5 text-muted-foreground">
                              {t("orders.detailDrawer.overview.rentalPeriod", {
                                from: formatDate(item.startDate, intlLocale),
                                to: formatDate(item.endDate, intlLocale),
                                days: item.rentalDays,
                              })}
                            </p>
                            <dl className="mt-1 divide-y divide-border/50">
                              <MoneyRow
                                label={t("orders.detailDrawer.overview.unitDailyRate")}
                                value={formatCurrencyRate(item.dailyRate, order.currency, intlLocale)}
                              />
                              <MoneyRow
                                label={t("orders.detailDrawer.overview.lineRentalTotal", {
                                  count: item.quantity,
                                  days: item.rentalDays,
                                })}
                                value={formatCurrencyRate(item.rentalAmount, order.currency, intlLocale)}
                                description={t("orders.detailDrawer.overview.rentalCalculation", {
                                  rate: formatCurrencyRate(item.dailyRate, order.currency, intlLocale),
                                  count: item.quantity,
                                  days: item.rentalDays,
                                  amount: formatCurrencyRate(item.rentalAmount, order.currency, intlLocale),
                                })}
                              />
                            </dl>
                          </div>
                        ))}
                      </div>
                      <div className="border-t border-border px-4 py-1">
                        <h4 className="pt-3 text-sm font-semibold">
                          {t("orders.detailDrawer.overview.customerPaymentTitle")}
                        </h4>
                        <dl className="mt-1 divide-y divide-border/50">
                          <MoneyRow
                            label={t("orders.detailDrawer.overview.rentalAmount")}
                            value={formatCurrencyRate(order.totalRentalAmount, order.currency, intlLocale)}
                          />
                          <MoneyRow
                            label={t("orders.detailDrawer.overview.depositAmount")}
                            value={formatCurrencyRate(order.totalDepositAmount, order.currency, intlLocale)}
                          />
                          {((order.deliveryFee ?? 0) + (order.returnFee ?? 0)) > 0 && (
                            <MoneyRow
                              label={t("orders.detailDrawer.overview.shippingAmount")}
                              value={formatCurrencyRate((order.deliveryFee ?? 0) + (order.returnFee ?? 0), order.currency, intlLocale)}
                            />
                          )}
                          <MoneyRow
                            label={t("orders.detailDrawer.overview.totalAmount")}
                            value={formatCurrencyRate(order.totalAmount, order.currency, intlLocale)}
                          />
                        </dl>
                      </div>
                      <div className="border-t border-border px-4 py-1">
                        <h4 className="pt-3 text-sm font-semibold">
                          {t("orders.detailDrawer.earnings.sectionTitle")}
                        </h4>
                        <dl className="mt-1 divide-y divide-border/50">
                          <MoneyRow
                            label={t("orders.detailDrawer.earnings.rentalAmount")}
                            value={formatCurrencyRate(breakdown.rentalAmount, order.currency, intlLocale)}
                          />
                          <MoneyRow
                            label={t("orders.detailDrawer.earnings.platformFee")}
                            value={
                              <span className="text-error font-medium">
                                - {formatCurrencyRate(breakdown.platformFee, order.currency, intlLocale)}
                              </span>
                            }
                          />
                          <MoneyRow
                            label={t("orders.detailDrawer.earnings.deductions")}
                            value={
                              breakdown.deductions > 0 ? (
                                <span className="text-success font-medium">
                                  + {formatCurrencyRate(breakdown.deductions, order.currency, intlLocale)}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">{formatCurrencyRate(0, order.currency, intlLocale)}</span>
                              )
                            }
                          />
                          <MoneyRow
                            label={t("orders.detailDrawer.earnings.shippingEarned")}
                            value={
                              breakdown.shippingEarned > 0 ? (
                                <span className="text-success font-medium">
                                  + {formatCurrencyRate(breakdown.shippingEarned, order.currency, intlLocale)}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">
                                  {order.delivery?.method === "Pickup"
                                    ? t("orders.detailDrawer.earnings.zeroPickup", { amount: formatCurrencyRate(0, order.currency, intlLocale) })
                                    : formatCurrencyRate(0, order.currency, intlLocale)}
                                </span>
                              )
                            }
                          />
                        </dl>
                      </div>
                      <div className="border-t border-border px-4 py-2">
                        <dl>
                          <MoneyRow
                            label={t("orders.detailDrawer.earnings.netPayable")}
                            value={
                              <span className="text-lg font-bold text-primary">
                                {formatCurrencyRate(breakdown.netSupplierPayable, order.currency, intlLocale)}
                              </span>
                            }
                            description={t("orders.detailDrawer.overview.depositNote")}
                          />
                        </dl>
                      </div>
                    </section>
                  );
                })()}
              </div>
            )}

            {/* TAB 2: THIẾT BỊ & BÀN GIAO */}
            {activeTab === "items" && (
              <div className="space-y-4">
                {handoverItems.length === 0 && (
                  <EmptyState
                    className="[&_[data-slot=empty-media]]:bg-transparent"
                    title={t(isAwaitingHandover ? "orders.detailDrawer.empty.handoverWaiting" : "orders.detailDrawer.empty.handoverTitle")}
                    description={t("orders.detailDrawer.empty.handoverDescription")}
                    icon={<FileCheck />}
                  />
                )}
                {handoverItems.map((item) => {
                  const units = (item.units ?? [])
                    .map((unit, index) => ({ ...unit, machineIndex: index + 1 }))
                    .filter(hasUnitHandover);
                  return (
                    <article
                      className="space-y-4 rounded-xl border border-border bg-background p-4"
                      key={item.rentalItemId}
                    >
                      {(handoverItems.length > 1 || item.status === "COMPLETED") && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {handoverItems.length > 1 && (
                            <h4 className="text-sm font-semibold">{item.name || t("common.rentalEquipment")}</h4>
                          )}
                          <ReviewAction
                            itemId={item.rentalItemId}
                            itemName={item.name || t("common.rentalEquipment")}
                            itemStatus={item.status}
                            onActiveChange={(active) => {
                              setRetainedReviewItem(active ? item : null);
                            }}
                            onRefresh={onRefresh}
                            orderId={order.orderId}
                            reviewStatus={item.reviewStatus}
                          />
                        </div>
                      )}

                      {/* Thông tin bàn giao */}
                      {item.handover?.actualHandoverAt ? (
                        <div className="space-y-2 rounded-lg border border-success/30 bg-success/10 p-4 text-foreground">
                          <p className="flex items-start gap-2 font-semibold">
                            <CheckCircle2 className="mt-1 size-4 shrink-0 text-success" />
                            {t("orders.detailDrawer.items.handedOverAt", {
                              date: formatDate(item.handover.actualHandoverAt, intlLocale, true),
                            })}
                          </p>
                          {item.handover.actualRecipientName && (
                            <p className="text-foreground">
                              {t("orders.detailDrawer.items.actualRecipient")}{" "}
                              <strong className="font-semibold">{item.handover.actualRecipientName}</strong>
                              {item.handover.actualRecipientPhone && ` · ${item.handover.actualRecipientPhone}`}
                            </p>
                          )}
                          {item.handover.note && (
                            <p className="text-muted-foreground italic">&quot;{item.handover.note}&quot;</p>
                          )}
                          {item.handover.renterAcknowledgedAt ? (
                            <p className="flex items-start gap-2 text-foreground">
                              <CheckCircle2 className="mt-1 size-4 shrink-0 text-success" />
                              {t("orders.detailDrawer.items.renterAcknowledgedAt", {
                                date: formatDate(item.handover.renterAcknowledgedAt, intlLocale, true),
                              })}
                            </p>
                          ) : (
                            <p className="flex items-start gap-2 text-muted-foreground">
                              <Clock className="mt-1 size-4 shrink-0 text-muted-foreground" />
                              {t("orders.detailDrawer.items.waitingRenterAck")}
                            </p>
                          )}
                          {/* Ảnh bằng chứng bàn giao máy */}
                          {(() => {
                            const handover = item.handover as DrawerHandover | undefined;
                            const photos: string[] =
                              handover?.mediaIds ||
                              handover?.units?.flatMap((u) => u.mediaIds || []) ||
                              [];
                            if (!photos.length) return null;
                            return (
                              <MediaThumbnailList
                                itemId={item.rentalItemId}
                                mediaIds={photos}
                                size="sm"
                                title={t("orders.detailDrawer.items.handoverPhotosTitle")}
                              />
                            );
                          })()}
                        </div>
                      ) : null}
                      {units.length > 0 && (
                        <div className="divide-y divide-border">
                          {units.map((unit) => (
                            <section className="space-y-3 py-3 first:pt-0 last:pb-0" key={unit.assignmentId}>
                              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                                <h4 className="font-semibold">
                                  {t("orders.detailDrawer.items.machineNumber", { index: unit.machineIndex })}
                                  <span className="ml-2 font-mono font-normal text-muted-foreground">
                                    ({unit.assignmentId.slice(-8)})
                                  </span>
                                </h4>
                                {unit.handoverCondition && <Badge className="text-sm" variant="muted">{getUnitConditionLabel(unit.handoverCondition)}</Badge>}
                              </div>
                              {unit.handoverNote && <p className="whitespace-pre-wrap text-muted-foreground">{unit.handoverNote}</p>}
                              <MediaThumbnailList
                                itemId={item.rentalItemId}
                                mediaIds={unit.handoverMediaIds}
                                title={t("orders.detailDrawer.items.handoverPhotosTitle")}
                              />
                            </section>
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}

            {/* TAB 3: YÊU CẦU TRẢ & THU HỒI */}
            {activeTab === "returns" && (
              <div className="space-y-4">
                {returnItems.length === 0 && (
                  <EmptyState
                    className="[&_[data-slot=empty-media]]:bg-transparent"
                    title={t("orders.detailDrawer.empty.returnsTitle")}
                    description={t("orders.detailDrawer.empty.returnsDescription")}
                    icon={<ArrowDownLeft />}
                  />
                )}
                {returnItems.map((item) => {
                  const reqs = (item.returnRequests as ReturnRequestResponse[] | undefined) ?? [];

                  return (
                    <div className="rounded-xl border border-border/70 bg-background p-4 space-y-3.5 shadow-2xs" key={item.rentalItemId}>
                      {returnItems.length > 1 && (
                        <h4 className="text-sm font-semibold">{item.name || t("common.rentalEquipment")}</h4>
                      )}

                      {reqs.length > 0 && (
                        <div className="space-y-3">
                          {reqs.map((req) => {
                            const statusInfo = formatReturnRequestStatus(req.status);

                            return (
                              <div
                                className="rounded-lg bg-muted/40 p-3.5 space-y-2.5"
                                key={req.returnRequestId}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <Badge variant={statusInfo.variant}>
                                      {getReturnRequestStatusLabel(req.status)}
                                    </Badge>
                                    {req.isOverdue && (
                                      <Badge variant="destructive">
                                        <AlertTriangle className="mr-1 size-3" /> {t("orders.detailDrawer.returns.overdue24h")}
                                      </Badge>
                                    )}
                                  </div>

                                </div>

                                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-y-1 gap-x-4 text-muted-foreground text-sm">
                                  <div>
                                    {t("orders.detailDrawer.returns.declaredReturnAt")}{" "}
                                    <strong className="text-foreground">{formatDate(req.actualReturnAt, intlLocale, true)}</strong>
                                  </div>
                                  <div>
                                    {t("orders.detailDrawer.returns.submittedAt")}{" "}
                                    <span className="text-foreground">{formatDate(req.submittedAt, intlLocale, true)}</span>
                                  </div>
                                  <div>
                                    {t("orders.detailDrawer.returns.confirmationDeadline")}{" "}
                                    <span className="text-foreground">{formatDate(req.confirmationDeadlineAt, intlLocale, true)}</span>
                                  </div>
                                  {req.note && <div className="sm:col-span-2 text-foreground italic">&quot;{req.note}&quot;</div>}
                                </dl>

                                {/* Units list */}
                                {req.units && req.units.length > 0 && (
                                  <div className="space-y-1.5 pt-1">
                                    <span className="font-semibold text-muted-foreground text-sm">
                                      {t("orders.detailDrawer.returns.returnedUnitsTitle", { count: req.units.length })}
                                    </span>
                                    <div className="space-y-1.5">
                                      {req.units.map((unit, uIdx) => {
                                        const uStatus = formatReturnRequestStatus(unit.status);
                                        return (
                                          <div
                                            className="rounded border border-border/50 bg-background/60 p-2 text-sm space-y-1.5"
                                            key={unit.rentalUnitAssignmentId}
                                          >
                                            <div className="flex flex-wrap items-start justify-between gap-2">
                                              <span>
                                                {t("orders.detailDrawer.items.machineNumber", { index: uIdx + 1 })}{" "}
                                                <span className="font-mono text-muted-foreground text-sm">
                                                  ({unit.rentalUnitAssignmentId.slice(-8)})
                                                </span>
                                              </span>
                                              <div className="flex flex-wrap items-center gap-1.5">
                                                <Badge variant={uStatus.variant}>
                                                  {getReturnRequestStatusLabel(unit.status)}
                                                </Badge>
                                                {unit.closedAt && (
                                                  <span className="text-muted-foreground text-sm">
                                                    ({formatDate(unit.closedAt, intlLocale, true)})
                                                  </span>
                                                )}
                                              </div>
                                            </div>
                                            <SupplierUnitEvidence
                                              assignmentId={unit.rentalUnitAssignmentId}
                                              defaultOpen
                                              itemId={item.rentalItemId}
                                              returnRequestId={req.returnRequestId}
                                              subOrderId={order.subOrderId}
                                            />
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}

                                {/* Issues */}
                                {req.issues && req.issues.length > 0 && (
                                  <div className="space-y-1.5 border-t border-border/40 pt-1.5">
                                    {req.issues.map((iss) => (
                                      <div
                                        className="rounded bg-rose-50/70 border border-rose-200/60 p-2 text-sm text-rose-950 space-y-1"
                                        key={iss.issueId}
                                      >
                                        <p className="font-semibold">
                                          {t("orders.detailDrawer.returns.issueReportTitle", {
                                            role: iss.reporterRole,
                                            reason: iss.reason,
                                          })}
                                        </p>
                                        {iss.note && <p className="italic text-muted-foreground">&quot;{iss.note}&quot;</p>}
                                        {iss.mediaIds && iss.mediaIds.length > 0 && (
                                          <MediaThumbnailList
                                            itemId={item.rentalItemId}
                                            mediaIds={iss.mediaIds}
                                            size="sm"
                                            title={t("orders.detailDrawer.returns.issuePhotosTitle")}
                                          />
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {/* Resolutions */}
                                {req.resolutions && req.resolutions.length > 0 && (
                                  <div className="rounded-md bg-secondary/10 p-2.5 text-sm text-foreground space-y-1.5">
                                    <span className="font-semibold flex items-center gap-1 text-sm">
                                      <CheckCircle2 className="size-3 text-secondary" />
                                      {t("orders.detailDrawer.returns.adminResolutionTitle")}
                                    </span>
                                    {req.resolutions.map((res) => (
                                      <div className="border-l-2 border-secondary/30 pl-2 space-y-1" key={res.resolutionId}>
                                        <p className="font-medium">{getReturnDecisionLabel(res.decision)}</p>
                                        {res.decisionNote && <p className="italic text-muted-foreground">&quot;{res.decisionNote}&quot;</p>}
                                        {res.resolutionMediaIds && res.resolutionMediaIds.length > 0 && (
                                          <MediaThumbnailList
                                            itemId={item.rentalItemId}
                                            mediaIds={res.resolutionMediaIds}
                                            size="sm"
                                            title={t("orders.detailDrawer.returns.adminResolutionPhotosTitle")}
                                          />
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Danh sách biên bản thu hồi đã lập */}
                      {(() => {
                        const returnRecords = (item.returns as DrawerReturnRecord[] | undefined) ?? [];
                        if (!returnRecords.length) return null;
                        return (
                          <div className="space-y-2 pt-2 border-t border-border/60">
                            <span className="font-semibold text-muted-foreground text-sm flex items-center gap-1">
                              <CheckCircle2 className="size-3 text-emerald-600" />
                              {t("orders.detailDrawer.returns.returnRecordsTitle", { count: returnRecords.length })}
                            </span>
                            <div className="space-y-2">
                              {returnRecords.map((rec, rIdx) => (
                                <div
                                  className="rounded-lg border border-border/70 bg-muted/20 p-3 space-y-2 text-sm"
                                  key={rec.returnRecordId || rIdx}
                                >
                                  <div className="flex flex-wrap items-start justify-between gap-2">
                                    <span className="font-semibold text-foreground">
                                      {t("orders.detailDrawer.returns.returnRecordNumber", {
                                        index: rIdx + 1,
                                        date: formatDate(rec.submittedAt, intlLocale, true),
                                      })}
                                    </span>
                                    <Badge variant="success">{t("orders.detailDrawer.returns.returnedBadge")}</Badge>
                                  </div>
                                  {rec.note && <p className="italic text-muted-foreground">&quot;{rec.note}&quot;</p>}
                                  {rec.units && rec.units.length > 0 && (
                                    <div className="space-y-1.5">
                                      {rec.units.map((u, uIdx) => (
                                        <div
                                          className="rounded bg-background p-2 border border-border/60 text-sm space-y-1"
                                          key={u.rentalUnitAssignmentId || u.assignmentId || uIdx}
                                        >
                                          <div className="flex flex-wrap items-start justify-between gap-2">
                                            <span className="font-medium">
                                              {t("orders.detailDrawer.items.machineNumber", { index: uIdx + 1 })}
                                            </span>
                                            <Badge variant={u.condition === "DAMAGED" ? "destructive" : "default"}>
                                              {u.condition === "DAMAGED"
                                                ? t("orders.detailDrawer.returns.conditionDamaged")
                                                : t("orders.detailDrawer.returns.conditionNormal")}
                                            </Badge>
                                          </div>
                                          {u.description && <p className="text-muted-foreground italic">&quot;{u.description}&quot;</p>}
                                          {u.mediaIds && u.mediaIds.length > 0 && (
                                            <MediaThumbnailList
                                              itemId={item.rentalItemId}
                                              mediaIds={u.mediaIds}
                                              size="sm"
                                              title={t("orders.detailDrawer.returns.returnRecordPhotosTitle")}
                                            />
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  );
                })}
              </div>
            )}

            {/* TAB 4: QUYẾT TOÁN & CỌC */}
            {activeTab === "settlement" && (
              <div className="space-y-4">
                {settlementItems.length === 0 && (
                  <EmptyState
                    className="[&_[data-slot=empty-media]]:bg-transparent"
                    title={t("orders.detailDrawer.empty.settlementTitle")}
                    description={t("orders.detailDrawer.empty.settlementDescription")}
                    icon={<ShieldAlert />}
                  />
                )}
                {settlementItems.map((item) => {
                  const settlement = item.settlement;
                  const units = item.units ?? [];
                  const damagedUnits = units.filter(
                    (u) => u.returnCondition === "DAMAGED" || u.status === "RETURNED_DAMAGED",
                  );

                  const deadlineInfo = getDeductionTimeRemaining(settlement?.deductionDeadline);
                  const isOverdue = deadlineInfo.isOverdue;
                  const isSubmitted =
                    settlement?.deductionStatus === "SUBMITTED" ||
                    settlement?.deductionStatus === "ACCEPTED" ||
                    settlement?.deductionStatus === "DISPUTED" ||
                    settlement?.deductionStatus === "RESOLVED";

                  const canProposeDeduction =
                    item.status === "PENDING_SETTLEMENT" &&
                    item.depositAmount > 0 &&
                    damagedUnits.length > 0 &&
                    !isSubmitted &&
                    !isOverdue;

                  return (
                    <article
                      className="rounded-xl border border-border/70 bg-background p-4 space-y-3 shadow-2xs"
                      key={item.rentalItemId}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-2.5">
                        <div>
                          {settlementItems.length > 1 && (
                            <h4 className="text-sm font-semibold">{item.name || t("common.rentalEquipment")}</h4>
                          )}
                          <p className="text-sm text-muted-foreground">
                            {t("orders.detailDrawer.settlement.equipmentDeposit")}{" "}
                            <strong>{formatCurrencyRate(item.depositAmount, order.currency, intlLocale)}</strong>
                          </p>
                        </div>
                        {canProposeDeduction && (
                          <Button
                            className="bg-primary text-primary-foreground hover:bg-primary-hover"
                            onClick={() => {
                              setDeductionItem(item);
                              setIsDeductionOpen(true);
                            }}
                            size="sm"
                            type="button"
                          >
                            <ShieldAlert className="mr-1.5 size-4" />
                            {t("orders.detailDrawer.settlement.proposeDeduction")}
                          </Button>
                        )}
                      </div>

                      {/* Active deduction proposal window (Notice with remaining time) */}
                      {canProposeDeduction && (
                        <div className="rounded-lg border border-amber-300 bg-amber-50/80 p-4 text-sm text-amber-950 flex items-start gap-2.5">
                          <Clock className="mt-0.5 size-4 shrink-0 text-amber-600" />
                          <div className="space-y-1">
                            <p className="font-semibold text-amber-900">
                              {t("orders.detailDrawer.settlement.damagedAlertTitle", { count: damagedUnits.length })}
                            </p>
                            <p className="text-amber-800">
                              {t("orders.detailDrawer.settlement.damagedAlertDesc")}
                            </p>
                            <p className="flex flex-wrap items-baseline gap-x-1 gap-y-0.5 font-medium text-amber-950">
                              {t("orders.detailDrawer.settlement.timeRemainingLabel")}{" "}
                              <strong className="text-primary font-bold">
                                {formatRemainingTime(deadlineInfo)}
                              </strong>
                              {settlement?.deductionDeadline && (
                                <span className="text-sm font-normal text-amber-800">
                                  {" "}
                                  {t("orders.detailDrawer.settlement.deadlineLabel", {
                                    date: formatDate(settlement.deductionDeadline, intlLocale, true),
                                  })}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Overdue notice (Case 3: overdue 48h -> button hidden) */}
                      {damagedUnits.length > 0 && !isSubmitted && isOverdue && (
                        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-950 flex items-start gap-2">
                          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-600" />
                          <div className="space-y-2">
                            <p className="font-semibold">{t("orders.detailDrawer.settlement.overdueTitle")}</p>
                            <p className="text-red-900">
                              {t("orders.detailDrawer.settlement.overdueDesc", {
                                date: formatDate(settlement?.deductionDeadline, intlLocale, true),
                              })}
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Settlement state alerts */}
                      {settlement?.deductionStatus === "SUBMITTED" && (
                        <div className="rounded-lg border border-warning/30 bg-warning/10 p-4 text-sm text-foreground flex items-start gap-2">
                          <Clock className="mt-0.5 size-4 shrink-0 text-warning" />
                          <div className="space-y-2">
                            <p className="font-semibold">{t("orders.detailDrawer.settlement.submittedTitle")}</p>
                            <p className="text-foreground">
                              {t("orders.detailDrawer.settlement.submittedDescPrefix")}{" "}
                              <strong>{formatCurrencyRate(settlement.proposedDeductionAmount || 0, order.currency, intlLocale)}</strong>
                              {t("orders.detailDrawer.settlement.submittedDescSuffix")}
                            </p>
                            {settlement.renterResponseDeadline && (
                              <p className="text-sm text-foreground">
                                {t("orders.detailDrawer.settlement.renterResponseDeadline", {
                                  date: formatDate(settlement.renterResponseDeadline, intlLocale, true),
                                })}
                              </p>
                            )}
                          </div>
                        </div>
                      )}

                      {settlement?.deductionStatus === "DISPUTED" && (
                        <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-950 flex items-start gap-2">
                          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-red-600" />
                          <div className="space-y-2">
                            <p className="font-semibold">{t("orders.detailDrawer.settlement.disputedTitle")}</p>
                            <p className="text-red-900">
                              {t("orders.detailDrawer.settlement.disputedDesc")}
                            </p>
                          </div>
                        </div>
                      )}

                      {(settlement?.deductionStatus === "ACCEPTED" || settlement?.deductionStatus === "RESOLVED") && (
                        <div className="rounded-lg border border-success/30 bg-success/10 p-4 text-sm text-foreground flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                          <div className="space-y-2">
                            <p className="font-semibold">
                              {settlement.deductionStatus === "RESOLVED"
                                ? t("orders.detailDrawer.settlement.resolvedTitle")
                                : t("orders.detailDrawer.settlement.acceptedTitle")}
                            </p>
                            <p className="text-foreground">
                              {t("orders.detailDrawer.settlement.finalDeductionPrefix")}{" "}
                              <strong>
                                {formatCurrencyRate(
                                  settlement.finalDeductionAmount ?? settlement.proposedDeductionAmount ?? 0,
                                  order.currency,
                                  intlLocale,
                                )}
                              </strong>.
                              {settlement.depositRefundAmount != null && (
                                <span>
                                  {" "}
                                  {t("orders.detailDrawer.settlement.depositRefundSuffix", {
                                    amount: formatCurrencyRate(settlement.depositRefundAmount, order.currency, intlLocale),
                                  })}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Case 1: All units normal */}
                      {damagedUnits.length === 0 && !isSubmitted && !settlement?.finalDeductionAmount && Boolean(settlement?.returnsCompletedAt || settlement?.settledAt) && (
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-950 flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                          <div className="space-y-2">
                            <p className="font-semibold">{t("orders.detailDrawer.settlement.allNormalTitle")}</p>
                            <p className="text-emerald-900">
                              {t("orders.detailDrawer.settlement.allNormalPrefix")} <strong>0 ₫</strong>.
                              {settlement?.depositRefundAmount != null && (
                                <span>
                                  {" "}
                                  {t("orders.detailDrawer.settlement.allNormalRefundSuffix", {
                                    amount: formatCurrencyRate(settlement.depositRefundAmount, order.currency, intlLocale),
                                  })}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}
      </FormDrawer>

      {/* Handover Drawer instance */}
      {isHandoverOpen && order ? (
        <SupplierHandoverDrawer
          defaultRecipientName={order.delivery?.recipientName}
          defaultRecipientPhone={order.delivery?.recipientPhone}
          items={order.items ?? []}
          key={order.subOrderId}
          onOpenChange={setIsHandoverOpen}
          onSuccess={onChanged}
          open={isHandoverOpen}
          subOrderCode={order.subOrderCode || order.subOrderId}
          subOrderId={order.subOrderId}
        />
      ) : null}

      {/* Return Dialog instance */}
      {returnItem && order && (
        <SupplierReturnDialog
          subOrderId={order.subOrderId}
          itemId={returnItem.rentalItemId}
          itemName={returnItem.name || t("common.rentalEquipment")}
          onOpenChange={(op) => {
            setIsReturnOpen(op);
            if (!op) setReturnItem(null);
          }}
          onSuccess={onChanged}
          open={isReturnOpen}
          units={(returnItem.units ?? []).map((u) => ({
            assignmentId: u.assignmentId,
            assetId: u.assetId,
            status: u.status,
            returnCondition: u.returnCondition ?? null,
          }))}
        />
      )}

      {/* Deduction Dialog instance */}
      {deductionItem && (
        <SupplierDeductionDialog
          currency={order?.currency}
          damagedAssets={(deductionItem.units ?? [])
            .map((u, idx) => ({ ...u, index: idx + 1 }))
            .filter((u) => u.returnCondition === "DAMAGED" || u.status === "RETURNED_DAMAGED")
            .map((u) => ({
              assignmentId: u.assignmentId,
              assetId: u.assetId,
              label: t("orders.detailDrawer.items.machineWithId", {
                index: u.index,
                id: u.assetId.slice(-8),
              }),
            }))}
          itemId={deductionItem.rentalItemId}
          itemName={deductionItem.name || t("common.rentalEquipment")}
          maxDepositAmount={deductionItem.depositAmount}
          onOpenChange={(op) => {
            setIsDeductionOpen(op);
            if (!op) setDeductionItem(null);
          }}
          onSuccess={onChanged}
          open={isDeductionOpen}
        />
      )}

    </>
  );
}
