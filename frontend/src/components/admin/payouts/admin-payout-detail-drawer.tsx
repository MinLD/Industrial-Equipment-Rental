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
  Mail,
  MapPin,
  Package,
  Phone,
  QrCode,
  Receipt,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { FormDrawer } from "@/components/forms/form-drawer";
import { ClickToCopy } from "@/components/ui/click-to-copy";
import { Button } from "@/components/ui/button";
import {
  formatAdminCurrency,
  formatAdminDateTime,
} from "@/components/admin/admin-format";
import {
  getPayoutEntitiesDetailsAction,
  type ResolvedPayoutEntities,
} from "@/services/actions/admin-financial-details-actions";
import type { AdminPayoutListItem } from "@/types/admin-payouts";
import { getPayoutStatusBadge } from "./admin-payout-columns";

type AdminPayoutDetailDrawerProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  payout: AdminPayoutListItem | null;
};

export function AdminPayoutDetailDrawer({
  onOpenChange,
  open,
  payout,
}: AdminPayoutDetailDrawerProps) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [entities, setEntities] = useState<ResolvedPayoutEntities | null>(null);

  const formatDate = (value: string | null | undefined, withTime = true) =>
    formatAdminDateTime(value, locale, { withTime, useHoChiMinhTimeZone: true });

  useEffect(() => {
    if (!open || !payout) return;

    let isMounted = true;
    void getPayoutEntitiesDetailsAction({
      supplierId: payout.supplierId,
      rentalOrderId: payout.rentalOrderId,
      rentalItemId: payout.rentalItemId,
      completedBy: payout.completedBy,
    }).then((res) => {
      if (isMounted) {
        setEntities(res.success ? res.data : null);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [open, payout]);

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      setEntities(null);
    }
    onOpenChange(isOpen);
  };

  if (!payout) return null;

  const displayRef = payout.payoutRef || payout.payoutId.slice(0, 8);
  const isPending =
    payout.status === "PENDING_PAYOUT" ||
    payout.status === "PENDING" ||
    payout.status === "WAITING";

  const handleCopy = (text: string, key: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(t("common.copiedToast", { value: text }));
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const rawPayout = payout as Record<string, unknown>;
  const effectiveQrUrl =
    payout.qrUrl ||
    (rawPayout.qRUrl as string | undefined) ||
    (rawPayout.QrUrl as string | undefined) ||
    (rawPayout.QRUrl as string | undefined) ||
    (payout.recipientBankCode && payout.recipientAccountNumber
      ? `https://img.vietqr.io/image/${payout.recipientBankCode}-${payout.recipientAccountNumber}-compact2.png?amount=${Math.round(payout.amount || 0)}&addInfo=${encodeURIComponent(payout.transferCode || "")}&accountName=${encodeURIComponent(payout.recipientAccountHolderName || "")}`
      : null);

  return (
    <FormDrawer
      className="sm:max-w-xl"
      description={
        <div className="flex items-center gap-1 font-mono text-xs text-muted-foreground">
          <span>{t("common.id")}:</span>
          <ClickToCopy text={payout.payoutId} />
        </div>
      }
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            {isPending
              ? t("payouts.drawer.footerPending")
              : t("payouts.drawer.footerCompleted")}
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
          <span className="shrink-0">{t("payouts.drawer.title")}</span>
          <span className="break-all font-mono text-sm font-bold text-primary" title={`#${displayRef}`}>
            #{displayRef}
          </span>
        </div>
      }
    >
      <div className="space-y-2 p-2">
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
          <div className="flex min-w-0 flex-col items-start gap-3 sm:flex-row sm:justify-between">
            <div className="min-w-0">
              <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {t("payouts.drawer.payoutAmount")}
              </span>
              <p className="mt-1 text-xl font-bold tracking-tight text-emerald-600 sm:text-2xl dark:text-emerald-400" data-slot="financial-amount">
                {formatAdminCurrency(payout.amount, payout.currency || "VND", locale)}
              </p>
            </div>
            {getPayoutStatusBadge(payout.status, t)}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <div className="flex items-center gap-1">
              <Calendar className="size-3.5 text-muted-foreground" />
              <span>{t("payouts.drawer.createdLabel", { date: formatDate(payout.createdAt) })}</span>
            </div>
            {payout.completedAt ? (
              <div className="flex items-center gap-1">
                <Calendar className="size-3.5 text-emerald-600" />
                <span>{t("payouts.drawer.completedLabel", { date: formatDate(payout.completedAt) })}</span>
              </div>
            ) : null}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
          <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-foreground">
            <Building2 className="size-4 text-primary" />
            <span>{t("payouts.drawer.bankSection")}</span>
          </div>

          <div className="space-y-2 text-xs sm:text-sm">
            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-muted-foreground">{t("payouts.drawer.accountHolder")}</span>
              <span className="font-semibold uppercase text-foreground">
                {payout.recipientAccountHolderName || "—"}
              </span>
            </div>

            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-muted-foreground">{t("payouts.drawer.accountNumber")}</span>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-foreground">
                  {payout.recipientAccountNumber || "—"}
                </span>
                {payout.recipientAccountNumber ? (
                  <button
                    className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    onClick={() => handleCopy(payout.recipientAccountNumber!, "account")}
                    title={t("payouts.drawer.copyAccountTitle")}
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
              <span className="text-muted-foreground">{t("payouts.drawer.bankName")}</span>
              <span className="font-medium text-foreground">
                {payout.recipientBankCode || "—"}
              </span>
            </div>
          </div>

          {effectiveQrUrl ? (
            <div className="mt-3 flex flex-col items-center">
              <span className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                <QrCode className="size-3.5 text-primary" />
                {t("payouts.drawer.qrHeading")}
              </span>
              <div className="overflow-hidden rounded-lg border border-border bg-white p-2 shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  alt={t("payouts.drawer.qrAlt")}
                  className="size-44 object-contain"
                  src={effectiveQrUrl}
                />
              </div>
              <a
                className="mt-2 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                href={effectiveQrUrl}
                rel="noreferrer"
                target="_blank"
              >
                <span>{t("payouts.drawer.openOriginalQr")}</span>
                <ExternalLink className="size-3" />
              </a>
            </div>
          ) : (
            <div className="mt-2 flex flex-col items-center justify-center rounded p-3 text-center">
              <QrCode className="mb-1.5 size-6 text-muted-foreground/40" />
              <span className="text-xs text-muted-foreground">
                {t("payouts.drawer.noQr")}
              </span>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
          <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-foreground">
            <CreditCard className="size-4 text-primary" />
            <span>{t("payouts.drawer.transferContentSection")}</span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-background p-2.5 border border-border/60">
            <span className="font-mono text-sm font-bold text-foreground">
              {payout.transferCode || "—"}
            </span>
            {payout.transferCode ? (
              <button
                className="flex items-center gap-1 rounded border border-border bg-muted/50 px-2 py-1 text-xs font-medium text-foreground hover:bg-muted"
                onClick={() => handleCopy(payout.transferCode!, "transferCode")}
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
            {t("payouts.drawer.transferContentHint")}
          </p>
          {payout.externalTransferReference || payout.completedBy ? (
            <div className="mt-2.5 space-y-1.5 text-xs sm:text-sm">
              {payout.externalTransferReference ? (
                <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between min-w-0 gap-2">
                  <span className="text-muted-foreground shrink-0">{t("payouts.drawer.externalRef")}</span>
                  <ClickToCopy className="font-mono text-xs text-foreground min-w-0" text={payout.externalTransferReference} />
                </div>
              ) : null}
              {payout.completedBy ? (
                <div className="flex flex-col gap-1 pt-1">
                  <span className="text-muted-foreground">{t("payouts.drawer.completedBy")}</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-foreground">
                      {entities?.completedByUser?.name || t("common.adminFallback")}
                    </span>
                    <ClickToCopy
                      className="font-mono text-xs text-muted-foreground"
                      text={payout.completedBy}
                    />
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {payout.supplierId ? (
          <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
            <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-foreground">
              <Building2 className="size-4 text-primary" />
              <span>{t("payouts.drawer.supplierSection")}</span>
            </div>
            <div className="flex items-start gap-3">
              <Avatar className="size-11 shrink-0 rounded-xl border border-border shadow-xs">
                {entities?.supplier?.logoUrl ? (
                  <AvatarImage alt={entities.supplier.name} src={entities.supplier.logoUrl} />
                ) : null}
                <AvatarFallback className="rounded-xl bg-primary/10 text-xs font-bold text-primary">
                  {entities?.supplier?.name?.slice(0, 2).toUpperCase() || <Building2 className="size-5" />}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1 space-y-1 text-xs sm:text-sm">
                <div>
                  <h4 className="font-bold text-foreground text-sm sm:text-base">
                    {entities?.supplier?.name || t("common.supplierFallback")}
                  </h4>
                  <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                    <span>{t("common.id")}:</span>
                    <ClickToCopy display={payout.supplierId.slice(0, 8) + "..."} text={payout.supplierId} />
                  </div>
                </div>
                {entities?.supplier?.contactPhone ? (
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground pt-0.5">
                    <Phone className="size-3.5 text-primary shrink-0" />
                    <a className="font-medium text-foreground hover:text-primary hover:underline" href={`tel:${entities.supplier.contactPhone}`}>
                      {entities.supplier.contactPhone}
                    </a>
                  </div>
                ) : null}
                {entities?.supplier?.contactEmail ? (
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Mail className="size-3.5 text-primary shrink-0" />
                    <a className="hover:text-primary hover:underline break-all" href={`mailto:${entities.supplier.contactEmail}`}>
                      {entities.supplier.contactEmail}
                    </a>
                  </div>
                ) : null}
                {entities?.supplier?.address ? (
                  <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
                    <MapPin className="size-3.5 text-primary shrink-0 mt-0.5" />
                    <span>{entities.supplier.address}</span>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
          <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-foreground">
            <Package className="size-4 text-primary" />
            <span>{t("payouts.drawer.orderSection")}</span>
          </div>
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
                <h5 className="truncate text-xs sm:text-sm font-bold text-foreground">{entities.order.device.name}</h5>
                {entities.order.device.startDate && entities.order.device.endDate ? (
                  <p className="truncate text-xs text-muted-foreground">
                    {t("payouts.drawer.rentalPeriod", {
                      start: formatDate(entities.order.device.startDate, false),
                      end: formatDate(entities.order.device.endDate, false),
                      days: entities.order.device.rentalDays || 1,
                      quantity: entities.order.device.quantity || 1,
                    })}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
          <div className="space-y-1.5 text-xs sm:text-sm">
            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-muted-foreground">{t("payouts.drawer.orderCode")}</span>
              <ClickToCopy className="font-semibold text-foreground" text={payout.orderCode || entities?.order?.orderCode} />
            </div>
            {entities?.order?.recipientName ? (
              <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-muted-foreground shrink-0">{t("payouts.drawer.recipientName")}</span>
                <span className="font-semibold text-foreground">
                  {entities.order.recipientName}
                </span>
              </div>
            ) : null}
            {entities?.order?.recipientPhone ? (
              <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-muted-foreground shrink-0">{t("payouts.drawer.recipientPhone")}</span>
                <ClickToCopy
                  className="font-mono font-medium text-foreground"
                  text={entities.order.recipientPhone}
                />
              </div>
            ) : null}
            {entities?.order?.address ? (
              <div className="flex flex-col gap-1 pt-1">
                <span className="text-muted-foreground text-xs">{t("payouts.drawer.deliveryAddress")}</span>
                <p className="font-medium text-foreground leading-relaxed break-words bg-muted/40 p-2.5 rounded-lg border border-border/50 text-xs sm:text-sm">
                  {entities.order.address}
                </p>
              </div>
            ) : null}
            {payout.settlementRef ? (
              <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-muted-foreground">{t("payouts.drawer.settlementRef")}</span>
                <ClickToCopy className="font-mono text-foreground" text={payout.settlementRef} />
              </div>
            ) : null}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
          <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-foreground">
            <Receipt className="size-4 text-primary" />
            <span>{t("payouts.drawer.financialSection")}</span>
          </div>
          <div className="space-y-1.5 text-xs sm:text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t("payouts.drawer.originalRentalAmount")}</span>
              <span className="font-medium tabular-nums text-foreground">
                {payout.rentalAmount !== undefined
                  ? formatAdminCurrency(payout.rentalAmount, payout.currency || "VND", locale)
                  : "—"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t("payouts.drawer.platformFeeDeduction")}</span>
              <span className="font-medium tabular-nums text-foreground">
                {payout.platformFeeAmount !== undefined
                  ? `${payout.platformFeeAmount > 0 ? "- " : ""}${formatAdminCurrency(payout.platformFeeAmount, payout.currency || "VND", locale)}`
                  : "—"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t("payouts.drawer.damagePenaltyDeduction")}</span>
              <span className="font-medium tabular-nums text-foreground">
                {payout.finalDeductionAmount !== undefined
                  ? `${payout.finalDeductionAmount > 0 ? "+ " : ""}${formatAdminCurrency(payout.finalDeductionAmount, payout.currency || "VND", locale)}`
                  : "—"}
              </span>
            </div>
            <div className="flex justify-between font-bold text-sm sm:text-base bg-primary/10 rounded-lg p-2 mt-1">
              <span className="text-foreground">{t("payouts.drawer.netTransferAmount")}</span>
              <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatAdminCurrency(payout.amount, payout.currency || "VND", locale)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </FormDrawer>
  );
}
