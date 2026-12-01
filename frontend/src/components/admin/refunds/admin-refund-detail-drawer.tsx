"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  Building2,
  Calendar,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Mail,
  Package,
  Phone,
  QrCode,
  User,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  getRefundEntitiesDetailsAction,
  type ResolvedRefundEntities,
} from "@/services/actions/admin-financial-details-actions";
import { toast } from "sonner";
import { FormDrawer } from "@/components/forms/form-drawer";
import { ProductImage } from "@/components/products/product-image";
import { ClickToCopy } from "@/components/ui/click-to-copy";
import { Button } from "@/components/ui/button";
import type { AppLocale } from "@/i18n/locales";
import type { AdminManualRefundItem } from "@/types/admin-refunds";
import { formatEquipmentListingRate } from "@/utils/inventory";
import { formatSupplierOrderDate } from "@/utils/supplier-orders";
import { getManualRefundStatusBadge } from "./admin-refund-columns";

type AdminRefundDetailDrawerProps = {
  item: AdminManualRefundItem | null;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function AdminRefundDetailDrawer({
  item,
  onOpenChange,
  open,
}: AdminRefundDetailDrawerProps) {
  const t = useTranslations("admin");
  const locale = useLocale() as AppLocale;
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [entities, setEntities] = useState<ResolvedRefundEntities | null>(null);

  useEffect(() => {
    if (!open || !item) return;

    let isMounted = true;
    void getRefundEntitiesDetailsAction({
      renterId: item.renterId,
      rentalItemId: item.rentalItemId,
      completedBy: item.completedBy,
    }).then((res) => {
      if (isMounted) {
        setEntities(res.success ? res.data : null);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [open, item]);

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      setEntities(null);
    }
    onOpenChange(isOpen);
  };

  if (!item) return null;

  const displayRef = item.requirementRef || item.requirementId.slice(0, 8);
  const statusStr = String(item.status || "").toUpperCase();
  const isPending =
    statusStr.includes("PENDING") ||
    statusStr.includes("WAITING") ||
    statusStr === "1";

  const handleCopy = (text: string, key: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(t("common.copiedToast", { value: text }));
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <FormDrawer
      className="sm:max-w-xl"
      description={
        <div className="flex items-center gap-1 font-mono text-xs text-muted-foreground">
          <span>{t("common.id")}:</span>
          <ClickToCopy text={item.requirementId} />
        </div>
      }
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            {isPending
              ? t("refunds.drawer.footerPending")
              : t("refunds.drawer.footerCompleted")}
          </span>
          <Button
            onClick={() => onOpenChange(false)}
            type="button"
            variant="secondary"
          >
            {t("common.close")}
          </Button>
        </div>
      }
      onOpenChange={handleOpenChange}
      open={open}
      title={
        <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
          <span className="shrink-0">{t("refunds.drawer.title")}</span>
          <span className="break-all font-mono text-sm font-bold text-primary" title={`#${displayRef}`}>
            #{displayRef}
          </span>
        </div>
      }
    >
      <div className="space-y-2 p-2">
        {/* Highlight card: Refund amount & Status */}
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
          <div className="flex min-w-0 flex-col items-start gap-3 sm:flex-row sm:justify-between">
            <div className="min-w-0">
              <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {t("refunds.drawer.refundAmount")}
              </span>
              <p className="mt-1 text-xl font-bold tracking-tight text-primary sm:text-2xl" data-slot="financial-amount">
                {formatEquipmentListingRate(item.amount, item.currency || "VND", locale)}
              </p>
            </div>
            {getManualRefundStatusBadge(item.status, locale)}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <div className="flex items-center gap-1">
              <Calendar className="size-3.5 text-muted-foreground" />
              <span>
                {t("refunds.drawer.requestedLabel", {
                  date: formatSupplierOrderDate(item.createdAt, true, locale),
                })}
              </span>
            </div>
            {item.completedAt ? (
              <div className="flex items-center gap-1">
                <Calendar className="size-3.5 text-emerald-600" />
                <span>
                  {t("refunds.drawer.completedLabel", {
                    date: formatSupplierOrderDate(item.completedAt, true, locale),
                  })}
                </span>
              </div>
            ) : null}
          </div>
        </div>

        {/* Recipient bank account & QR code */}
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
          <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-foreground">
            <Building2 className="size-4 text-primary" />
            <span>{t("refunds.drawer.bankSection")}</span>
          </div>
          <div className="space-y-2 text-xs sm:text-sm">
            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-muted-foreground">
                {t("refunds.drawer.accountHolder")}
              </span>
              <span className="font-semibold uppercase text-foreground">
                {item.recipientAccountHolderName || "—"}
              </span>
            </div>

            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-muted-foreground">
                {t("refunds.drawer.accountNumber")}
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-foreground">
                  {item.recipientAccountNumber || "—"}
                </span>
                {item.recipientAccountNumber ? (
                  <button
                    className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    onClick={() => handleCopy(item.recipientAccountNumber!, "account")}
                    title={t("refunds.drawer.copyAccountTitle")}
                    type="button"
                  >
                    {copiedKey === "account" ? (
                      <Check className="size-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                  </button>
                ) : null}
              </div>
            </div>

            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-muted-foreground">
                {t("refunds.drawer.bankName")}
              </span>
              <span className="font-medium text-foreground">
                {item.recipientBankCode || "—"}
              </span>
            </div>
          </div>

          {/* QR image */}
          {item.qrUrl ? (
            <div className="mt-3 flex flex-col items-center">
              <span className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                <QrCode className="size-3.5 text-primary" />
                {t("refunds.drawer.qrHeading")}
              </span>
              <div className="overflow-hidden rounded-lg border border-border bg-white p-2 shadow-xs">
                <div className="relative size-44">
                  <ProductImage
                    fallback={
                      <>
                        <QrCode aria-hidden="true" className="size-6" />
                        <span className="px-3 text-center text-xs text-muted-foreground">
                          {t("refunds.drawer.qrErrorFallback")}
                        </span>
                      </>
                    }
                    imageClassName="object-contain"
                    loading="eager"
                    name={t("refunds.drawer.qrAlt")}
                    role="original"
                    sizes="176px"
                    src={item.qrUrl}
                  />
                </div>
              </div>
              <a
                className="mt-2 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                href={item.qrUrl}
                rel="noreferrer"
                target="_blank"
              >
                <span>{t("refunds.drawer.openOriginalQr")}</span>
                <ExternalLink className="size-3" />
              </a>
            </div>
          ) : (
            <div className="mt-2 flex flex-col items-center justify-center rounded p-3 text-center">
              <QrCode className="mb-1.5 size-6 text-muted-foreground/40" />
              <span className="text-xs text-muted-foreground">
                {t("refunds.drawer.noQr")}
              </span>
            </div>
          )}
        </div>

        {/* Transfer memo section */}
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
          <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-foreground">
            <CreditCard className="size-4 text-primary" />
            <span>{t("refunds.drawer.transferContentSection")}</span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-background p-2.5 border border-border/60">
            <span className="font-mono text-sm font-bold text-foreground">
              {item.transferCode || "—"}
            </span>
            {item.transferCode ? (
              <button
                className="flex items-center gap-1 rounded border border-border bg-muted/50 px-2 py-1 text-xs font-medium text-foreground hover:bg-muted"
                onClick={() => handleCopy(item.transferCode!, "transferCode")}
                type="button"
              >
                {copiedKey === "transferCode" ? (
                  <>
                    <Check className="size-3.5 text-emerald-600" />
                    <span>{t("common.copied")}</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" />
                    <span>{t("common.copy")}</span>
                  </>
                )}
              </button>
            ) : null}
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {t("refunds.drawer.transferContentHint")}
          </p>
        </div>

        {/* Renter card */}
        {item.renterId ? (
          <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
            <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-foreground">
              <User className="size-4 text-primary" />
              <span>{t("refunds.drawer.renterSection")}</span>
            </div>
            <div className="flex items-start gap-3">
              <Avatar className="size-11 shrink-0 rounded-full border border-border shadow-xs">
                {entities?.renter?.avatarUrl ? (
                  <AvatarImage alt={entities.renter.name} src={entities.renter.avatarUrl} />
                ) : null}
                <AvatarFallback className="rounded-full bg-primary/10 text-xs font-bold text-primary">
                  {entities?.renter?.name?.slice(0, 2).toUpperCase() || <User className="size-5" />}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1 space-y-1 text-xs sm:text-sm">
                <div>
                  <h4 className="font-bold text-foreground text-sm sm:text-base">
                    {entities?.renter?.name || t("common.renterFallback")}
                  </h4>
                  <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                    <span>{t("common.id")}:</span>
                    <ClickToCopy display={item.renterId.slice(0, 8) + "..."} text={item.renterId} />
                  </div>
                </div>
                {entities?.renter?.phoneNumber ? (
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground pt-0.5">
                    <Phone className="size-3.5 text-primary shrink-0" />
                    <a className="font-medium text-foreground hover:text-primary hover:underline" href={`tel:${entities.renter.phoneNumber}`}>
                      {entities.renter.phoneNumber}
                    </a>
                  </div>
                ) : null}
                {entities?.renter?.email ? (
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Mail className="size-3.5 text-primary shrink-0" />
                    <a className="hover:text-primary hover:underline break-all" href={`mailto:${entities.renter.email}`}>
                      {entities.renter.email}
                    </a>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        {/* Order & Settlement card */}
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
          <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-foreground">
            <FileText className="size-4 text-primary" />
            <span>{t("refunds.drawer.orderSection")}</span>
          </div>

          {/* Equipment summary */}
          {entities?.order?.device ? (
            <div className="mb-3 flex items-center gap-3 rounded-lg border border-border bg-muted/30 p-2.5">
              {entities.order.device.thumbnailUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  alt={entities.order.device.name}
                  className="size-12 shrink-0 rounded-md border border-border bg-background object-contain"
                  src={entities.order.device.thumbnailUrl}
                />
              ) : (
                <div className="grid size-12 shrink-0 place-items-center rounded-md border border-border bg-background text-muted-foreground">
                  <Package className="size-5 text-primary/60" />
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-0.5">
                <h5 className="truncate text-xs sm:text-sm font-bold text-foreground">
                  {entities.order.device.name}
                </h5>
                {entities.order.device.startDate && entities.order.device.endDate ? (
                  <p className="truncate text-xs text-muted-foreground">
                    {t("refunds.drawer.rentalPeriod", {
                      start: formatSupplierOrderDate(
                        entities.order.device.startDate,
                        false,
                        locale,
                      ),
                      end: formatSupplierOrderDate(
                        entities.order.device.endDate,
                        false,
                        locale,
                      ),
                      days: entities.order.device.rentalDays || 1,
                      quantity: entities.order.device.quantity || 1,
                    })}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5 text-xs sm:text-sm">
            {entities?.order?.orderCode ? (
              <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-muted-foreground">
                  {t("refunds.drawer.orderCode")}
                </span>
                <ClickToCopy
                  className="font-semibold text-foreground"
                  text={entities.order.orderCode}
                />
              </div>
            ) : null}
            {entities?.order?.recipientName ? (
              <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-muted-foreground shrink-0">
                  {t("refunds.drawer.recipientName")}
                </span>
                <span className="font-semibold text-foreground">
                  {entities.order.recipientName}
                </span>
              </div>
            ) : null}
            {entities?.order?.recipientPhone ? (
              <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-muted-foreground shrink-0">
                  {t("refunds.drawer.recipientPhone")}
                </span>
                <ClickToCopy
                  className="font-mono font-medium text-foreground"
                  text={entities.order.recipientPhone}
                />
              </div>
            ) : null}
            {entities?.order?.address ? (
              <div className="flex flex-col gap-1 pt-1">
                <span className="text-muted-foreground text-xs">
                  {t("refunds.drawer.deliveryAddress")}
                </span>
                <p className="font-medium text-foreground leading-relaxed break-words bg-muted/40 p-2.5 rounded-lg border border-border/50 text-xs sm:text-sm">
                  {entities.order.address}
                </p>
              </div>
            ) : null}
            {item.rentalItemId ? (
              <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between min-w-0 gap-2">
                <span className="text-muted-foreground shrink-0">
                  {t("refunds.drawer.rentalItemId")}
                </span>
                <ClickToCopy
                  className="font-mono text-xs text-foreground min-w-0"
                  display={item.rentalItemId.slice(0, 8) + "..."}
                  text={item.rentalItemId}
                />
              </div>
            ) : null}
            {item.settlementRef ? (
              <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between min-w-0 gap-2">
                <span className="text-muted-foreground shrink-0">
                  {t("refunds.drawer.settlementRef")}
                </span>
                <ClickToCopy
                  className="font-mono text-xs text-foreground min-w-0"
                  display={
                    item.settlementRef.length > 20
                      ? `${item.settlementRef.slice(0, 16)}...`
                      : item.settlementRef
                  }
                  text={item.settlementRef}
                />
              </div>
            ) : null}
            {item.externalTransferReference ? (
              <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between min-w-0 gap-2">
                <span className="text-muted-foreground shrink-0">
                  {t("refunds.drawer.externalRef")}
                </span>
                <ClickToCopy
                  className="font-mono text-xs text-foreground min-w-0"
                  display={
                    item.externalTransferReference.length > 24
                      ? `${item.externalTransferReference.slice(0, 20)}...`
                      : item.externalTransferReference
                  }
                  text={item.externalTransferReference}
                />
              </div>
            ) : null}
            {item.completedBy ? (
              <div className="flex flex-col gap-1 pt-1">
                <span className="text-muted-foreground">
                  {t("refunds.drawer.completedBy")}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-foreground">
                    {entities?.completedByUser?.name || t("common.adminFallback")}
                  </span>
                  <ClickToCopy
                    className="font-mono text-xs text-muted-foreground"
                    display={item.completedBy.slice(0, 8) + "..."}
                    text={item.completedBy}
                  />
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </FormDrawer>
  );
}
