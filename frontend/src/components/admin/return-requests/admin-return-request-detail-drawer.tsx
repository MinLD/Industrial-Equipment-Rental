"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  Building2,
  CalendarDays,
  CheckCircle2,
  Gavel,
  Mail,
  Package,
  Phone,
  RefreshCw,
  User,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ClickToCopy } from "@/components/ui/click-to-copy";
import {
  getReturnRequestEntitiesDetailsAction,
  type ResolvedReturnRequestEntities,
} from "@/services/actions/admin-financial-details-actions";

import { FormDrawer } from "@/components/forms/form-drawer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiResource } from "@/hooks/use-api-resource";
import { getIntlLocale, type AppLocale } from "@/i18n/locales";
import { getAdminReturnRequestDetail } from "@/services/admin-return-requests-service";
import {
  formatAssignmentStatus,
  formatRentalItemStatus,
  formatReturnDecision,
  formatReturnRequestStatus,
  formatUnitCondition,
} from "@/utils/rental-returns";
import { AdminResolveReturnDialog } from "./admin-resolve-return-dialog";

type AdminReturnRequestDetailDrawerProps = {
  requestId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRefresh?: () => void;
};

function formatDate(
  value: string | null | undefined,
  locale: AppLocale,
  withTime = true,
) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(getIntlLocale(locale), {
    dateStyle: "short",
    ...(withTime ? { timeStyle: "short" as const } : {}),
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

export function AdminReturnRequestDetailDrawer({
  requestId,
  open,
  onOpenChange,
  onRefresh,
}: AdminReturnRequestDetailDrawerProps) {
  const t = useTranslations("admin");
  const locale = useLocale() as AppLocale;
  const [activeTab, setActiveTab] = useState<"overview" | "inventory">("overview");

  const fetchDetailRequest = useCallback(
    () =>
      requestId
        ? getAdminReturnRequestDetail(requestId)
        : Promise.resolve({
            success: false as const,
            error: { status: 400, message: "", fieldErrors: {} },
          }),
    [requestId],
  );
  const { data, error, isLoading, refresh } = useApiResource(
    fetchDetailRequest,
    open && Boolean(requestId),
  );

  const [isResolveDialogOpen, setIsResolveDialogOpen] = useState(false);
  const [entities, setEntities] = useState<ResolvedReturnRequestEntities | null>(null);

  useEffect(() => {
    if (!open || !data) return;

    let isMounted = true;
    void getReturnRequestEntitiesDetailsAction({
      renterId: data.renterId,
      supplierId: data.supplierId,
      orderId: data.orderId,
      itemId: data.request?.itemId,
    }).then((res) => {
      if (isMounted) {
        setEntities(res.success ? res.data : null);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [open, data]);

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      setEntities(null);
    }
    onOpenChange(isOpen);
  };

  const handleRefresh = () => {
    void refresh();
    onRefresh?.();
  };

  const req = data?.request;
  const isActionable =
    req &&
    (req.status === "PendingSupplierConfirmation" ||
      req.status === "Disputed" ||
      req.units.some((u) => u.closedAt === null && u.rejectedAt === null));

  const statusInfo = formatReturnRequestStatus(req?.status, locale);
  const itemStatusLabel = formatRentalItemStatus(data?.itemStatus, locale);
  return (
    <>
      <FormDrawer
        activeTab={activeTab}
        className="detail-view sm:max-w-2xl"
        description={
          data
            ? t("returnRequests.drawer.descWithOrder", {
                orderCode: data.orderCode || data.orderId,
              })
            : t("returnRequests.drawer.descFallback")
        }
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Button
              disabled={isLoading}
              onClick={handleRefresh}
              size="sm"
              type="button"
              variant="secondary"
            >
              <RefreshCw className={`mr-1.5 size-4 ${isLoading ? "animate-spin" : ""}`} />
              {t("common.refresh")}
            </Button>

            <div className="flex flex-wrap items-center gap-2">
              {isActionable && data && (
                <Button
                  className="bg-primary text-primary-foreground hover:bg-hover-accent"
                  onClick={() => setIsResolveDialogOpen(true)}
                  size="sm"
                  type="button"
                >
                  <Gavel className="mr-1.5 size-4" />
                  {t("returnRequests.drawer.resolveButton")}
                </Button>
              )}

              <Button onClick={() => onOpenChange(false)} size="sm" type="button" variant="secondary">
                {t("common.close")}
              </Button>
            </div>
          </div>
        }
        onOpenChange={handleOpenChange}
        onTabChange={(tab) => setActiveTab(tab as typeof activeTab)}
        open={open}
        tabs={[
          { label: t("returnRequests.drawer.tabOverview"), value: "overview" },
          {
            label: t("returnRequests.drawer.tabInventory", {
              count: data?.inventoryUnits?.length ?? 0,
            }),
            value: "inventory",
          },
        ]}
        title={t("returnRequests.drawer.title")}
      >
        {error && data && <p className="mb-4 text-sm text-error" role="alert">{error}</p>}
        {isLoading && !data ? (
          <div className="space-y-4 p-4">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : !data || !req ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            {t("returnRequests.drawer.empty")}
          </div>
        ) : (
          <div className="space-y-6 pt-1 text-sm">
            {/* TAB 1: OVERVIEW & EQUIPMENT */}
            {activeTab === "overview" && (
              <div className="space-y-5">
                {/* Summary header card */}
                <div className="rounded-xl border border-border/60 bg-muted/30 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-foreground">
                        {t("returnRequests.drawer.requestHeading", {
                          id: req.returnRequestId.slice(0, 8),
                        })}
                      </h3>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {t("returnRequests.drawer.requestMeta", {
                          orderCode: data.orderCode || data.orderId,
                          date: formatDate(req.submittedAt, locale, true),
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
                      {req.isOverdue && (
                        <Badge variant="destructive">
                          {t("returnRequests.overdueBadge")}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-border/50 pt-3">
                    <span className="text-sm text-muted-foreground">
                      {t("returnRequests.drawer.itemStatusLabel")}
                    </span>
                    <span className="text-sm font-bold text-foreground">{itemStatusLabel}</span>
                  </div>
                </div>

                {/* Equipment card */}
                {entities?.order?.device ? (
                  <div className="flex items-start gap-3 rounded-xl border border-border bg-card p-3.5 shadow-xs">
                    {entities.order.device.thumbnailUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        alt={entities.order.device.name}
                        className="size-14 shrink-0 rounded-lg border border-border bg-background object-contain"
                        src={entities.order.device.thumbnailUrl}
                      />
                    ) : (
                      <div className="grid size-14 shrink-0 place-items-center rounded-lg border border-border bg-background text-muted-foreground">
                        <Package className="size-6 text-primary/60" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <span className="text-sm font-semibold text-primary uppercase tracking-wider">
                        {t("returnRequests.drawer.deviceBadge")}
                      </span>
                      <h4 className="font-bold text-sm text-foreground">
                        {entities.order.device.name}
                      </h4>
                      {entities.order.device.startDate && entities.order.device.endDate ? (
                        <p className="flex items-center gap-1 text-sm text-muted-foreground">
                          <CalendarDays className="size-3.5 text-muted-foreground shrink-0" />
                          <span>
                            {t("returnRequests.drawer.rentalPeriod", {
                              start: formatDate(
                                entities.order.device.startDate,
                                locale,
                                false,
                              ),
                              end: formatDate(
                                entities.order.device.endDate,
                                locale,
                                false,
                              ),
                              days: entities.order.device.rentalDays || 1,
                              quantity: entities.order.device.quantity || 1,
                            })}
                          </span>
                        </p>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {/* Renter & Supplier cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Renter */}
                  <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
                    <div className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold text-foreground">
                      <User className="size-4 text-primary" />
                      <span>{t("common.renterFallback")}</span>
                    </div>
                    <div className="flex items-start gap-3">
                      <Avatar className="size-10 shrink-0 rounded-full border border-border shadow-xs">
                        {entities?.renter?.avatarUrl ? (
                          <AvatarImage alt={entities.renter.name} src={entities.renter.avatarUrl} />
                        ) : null}
                        <AvatarFallback className="rounded-full bg-hover-accent text-sm font-bold text-primary">
                          {entities?.renter?.name?.slice(0, 2).toUpperCase() || <User className="size-4" />}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1 space-y-1 text-sm">
                        <h4 className="font-bold text-foreground text-sm">
                          {entities?.renter?.name || t("common.renterFallback")}
                        </h4>
                        <div className="flex items-center gap-1 text-sm text-muted-foreground">
                          <span>{t("common.id")}:</span>
                          <ClickToCopy display={data.renterId.slice(0, 8) + "..."} text={data.renterId} />
                        </div>
                        {entities?.renter?.phoneNumber ? (
                          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                            <Phone className="size-3.5 text-primary shrink-0" />
                            <a className="font-medium text-foreground hover:text-primary hover:underline" href={`tel:${entities.renter.phoneNumber}`}>
                              {entities.renter.phoneNumber}
                            </a>
                          </div>
                        ) : null}
                        {entities?.renter?.email ? (
                          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                            <Mail className="size-3.5 text-primary shrink-0" />
                            <a className="hover:text-primary hover:underline break-all" href={`mailto:${entities.renter.email}`}>
                              {entities.renter.email}
                            </a>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {/* Supplier */}
                  <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
                    <div className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold text-foreground">
                      <Building2 className="size-4 text-primary" />
                      <span>{t("common.supplierFallback")}</span>
                    </div>
                    <div className="flex items-start gap-3">
                      <Avatar className="size-10 shrink-0 rounded-lg border border-border shadow-xs">
                        {entities?.supplier?.logoUrl ? (
                          <AvatarImage alt={entities.supplier.name} src={entities.supplier.logoUrl} />
                        ) : null}
                        <AvatarFallback className="rounded-lg bg-hover-accent text-sm font-bold text-primary">
                          {entities?.supplier?.name?.slice(0, 2).toUpperCase() || <Building2 className="size-4" />}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1 space-y-1 text-sm">
                        <h4 className="font-bold text-foreground text-sm">
                          {entities?.supplier?.name || t("common.supplierFallback")}
                        </h4>
                        <div className="flex items-center gap-1 text-sm text-muted-foreground">
                          <span>{t("common.id")}:</span>
                          <ClickToCopy display={data.supplierId.slice(0, 8) + "..."} text={data.supplierId} />
                        </div>
                        {entities?.supplier?.contactPhone ? (
                          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                            <Phone className="size-3.5 text-primary shrink-0" />
                            <a className="font-medium text-foreground hover:text-primary hover:underline" href={`tel:${entities.supplier.contactPhone}`}>
                              {entities.supplier.contactPhone}
                            </a>
                          </div>
                        ) : null}
                        {entities?.supplier?.contactEmail ? (
                          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                            <Mail className="size-3.5 text-primary shrink-0" />
                            <a className="hover:text-primary hover:underline break-all" href={`mailto:${entities.supplier.contactEmail}`}>
                              {entities.supplier.contactEmail}
                            </a>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Timestamps & Address */}
                <div className="space-y-2.5 rounded-xl border border-border bg-card p-4 shadow-xs">
                  <h4 className="text-sm font-semibold text-foreground">
                    {t("returnRequests.drawer.timeAndAddressSection")}
                  </h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
                      <span className="text-muted-foreground">
                        {t("returnRequests.drawer.actualReturnAt")}
                      </span>
                      <span className="font-medium text-foreground">
                        {formatDate(req.actualReturnAt, locale, true)}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
                      <span className="text-muted-foreground">
                        {t("returnRequests.drawer.submittedAt")}
                      </span>
                      <span className="font-medium text-foreground">
                        {formatDate(req.submittedAt, locale, true)}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
                      <span className="text-muted-foreground">
                        {t("returnRequests.drawer.confirmationDeadlineAt")}
                      </span>
                      <span className="font-medium text-foreground">
                        {formatDate(req.confirmationDeadlineAt, locale, true)}
                      </span>
                    </div>
                    {entities?.order?.recipientName ? (
                      <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
                        <span className="text-muted-foreground">
                          {t("returnRequests.drawer.recipientName")}
                        </span>
                        <span className="font-semibold text-foreground">
                          {entities.order.recipientName} {entities.order.recipientPhone ? `(${entities.order.recipientPhone})` : ""}
                        </span>
                      </div>
                    ) : null}
                    {entities?.order?.address ? (
                      <div className="flex flex-col gap-1 pt-1 border-t border-border/40">
                        <span className="text-muted-foreground text-sm">
                          {t("returnRequests.drawer.deliveryAddress")}
                        </span>
                        <p className="font-medium text-foreground leading-relaxed break-words bg-muted/40 p-2.5 rounded-lg border border-border/50 text-sm">
                          {entities.order.address}
                        </p>
                      </div>
                    ) : null}
                    {req.note && (
                      <div className="flex flex-col gap-1 pt-1 border-t border-border/40">
                        <span className="text-muted-foreground text-sm">
                          {t("returnRequests.drawer.renterNote")}
                        </span>
                        <p className="italic text-foreground bg-muted/30 p-2 rounded text-sm">
                          &quot;{req.note}&quot;
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Units in request */}
                <div className="space-y-2.5 px-1">
                  <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                    {t("returnRequests.drawer.unitsHeading", {
                      count: req.units.length,
                    })}
                  </h4>
                  <div className="divide-y divide-border/60 rounded-lg border border-border/60 bg-background overflow-hidden">
                    {req.units.map((unit, idx) => {
                      const uStatus = formatReturnRequestStatus(unit.status, locale);
                      return (
                        <div
                          className="p-3 space-y-2"
                          key={unit.rentalUnitAssignmentId}
                        >
                          <div className="flex items-center justify-between">
                            <div className="space-y-0.5">
                              <span className="font-semibold text-foreground text-sm">
                                {t("returnRequests.drawer.unitNumber", {
                                  index: idx + 1,
                                })}
                              </span>
                              <p className="text-sm text-muted-foreground">
                                {unit.rentalUnitAssignmentId}
                              </p>
                            </div>
                            <div className="text-right space-y-0.5">
                              <Badge variant={uStatus.variant}>{uStatus.label}</Badge>
                              {unit.closedAt && (
                                <p className="text-sm text-muted-foreground">
                                  {t("returnRequests.drawer.confirmedAt", {
                                    date: formatDate(unit.closedAt, locale, true),
                                  })}
                                </p>
                              )}
                              {unit.rejectedAt && (
                                <p className="text-sm text-rose-600">
                                  {t("returnRequests.drawer.rejectedAt", {
                                    date: formatDate(unit.rejectedAt, locale, true),
                                  })}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Admin resolution history */}
                {req.resolutions && req.resolutions.length > 0 && (
                  <div className="space-y-2 px-1">
                    <h4 className="text-sm font-semibold text-blue-900 uppercase tracking-wider flex items-center gap-1.5">
                      <CheckCircle2 className="size-3.5 text-blue-600" />
                      {t("returnRequests.drawer.resolutionsHeading")}
                    </h4>
                    <div className="space-y-2">
                      {req.resolutions.map((res) => (
                        <div
                          className="rounded-lg border border-blue-200 bg-blue-50/50 p-3 space-y-1.5 text-blue-950"
                          key={res.resolutionId}
                        >
                          <div className="flex items-center justify-between font-semibold">
                            <span>{formatReturnDecision(res.decision, locale)}</span>
                            <span className="text-sm font-normal text-blue-800">
                              {formatDate(res.resolvedAt, locale, true)}
                            </span>
                          </div>
                          {res.decisionNote && (
                            <p className="text-foreground text-sm">
                              <strong>
                                {t("returnRequests.drawer.resolutionBasis")}
                              </strong>{" "}
                              {res.decisionNote}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: INVENTORY SYNC */}
            {activeTab === "inventory" && (
              <div className="space-y-4">
                {data.inventoryUnits && data.inventoryUnits.length > 0 ? (
                  <div className="divide-y divide-border/60 rounded-lg border border-border/60 bg-background overflow-hidden">
                    {data.inventoryUnits.map((inv, idx) => {
                      const asg = formatAssignmentStatus(
                        inv.assignmentStatus,
                        locale,
                      );
                      const cond = formatUnitCondition(
                        inv.returnCondition,
                        locale,
                      );
                      return (
                        <div className="p-3.5 space-y-2" key={inv.rentalUnitAssignmentId}>
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-foreground">
                              {t("returnRequests.drawer.unitNumber", {
                                index: idx + 1,
                              })}
                            </span>
                            <Badge variant={asg.isDamaged ? "destructive" : "default"}>
                              {asg.label}
                            </Badge>
                          </div>
                          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-muted-foreground pt-1">
                            <div>
                              {t("returnRequests.drawer.assignmentId")}{" "}
                              <span className="text-foreground">{inv.rentalUnitAssignmentId.slice(0, 8)}</span>
                            </div>
                            <div>
                              {t("returnRequests.drawer.assetId")}{" "}
                              <span className="text-foreground">{inv.assetId.slice(0, 8)}</span>
                            </div>
                            <div>
                              {t("returnRequests.drawer.allocationId")}{" "}
                              <span className="text-foreground">{inv.allocationId.slice(0, 8)}</span>
                            </div>
                            <div>
                              {t("returnRequests.drawer.unitConditionLabel")}{" "}
                              <strong className="text-foreground">{cond}</strong>
                            </div>
                            <div className="sm:col-span-2">
                              {t("returnRequests.drawer.allocationClosedAt")}{" "}
                              <strong className="text-foreground">
                                {inv.allocationClosedAt
                                  ? formatDate(
                                      inv.allocationClosedAt,
                                      locale,
                                      true,
                                    )
                                  : t("returnRequests.drawer.notClosedYet")}
                              </strong>
                            </div>
                          </dl>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-12 text-center text-muted-foreground">
                    {t("returnRequests.drawer.noInventory")}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </FormDrawer>

      {/* Admin Resolve Return Dialog instance */}
      {isResolveDialogOpen && req && data && (
        <AdminResolveReturnDialog
          itemId={req.itemId}
          onOpenChange={setIsResolveDialogOpen}
          onSuccess={handleRefresh}
          open={isResolveDialogOpen}
          requestId={req.returnRequestId}
          units={req.units}
        />
      )}
    </>
  );
}
