"use client";

import { CreditCard } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Separator } from "@/components/ui/separator";
import { getIntlLocale } from "@/i18n/locales";
import { useOrderPayment } from "@/providers/order-payment-provider";
import { formatEquipmentListingRate } from "@/utils/inventory";
import { normalizeOrderStatus } from "@/utils/order-payment";

const KNOWN_PAYMENT_STATUSES = new Set([
  "PENDING",
  "PAID",
  "EXPIRED",
  "CANCELLED",
  "LATE_PAYMENT_REFUND",
]);

function formatDate(value: string, intlLocale: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(intlLocale, {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="max-w-[68%] break-words text-right font-medium">{value}</dd>
  </div>;
}

export function OrderPaymentSummary({ rentalAmount, depositAmount }: { rentalAmount: number; depositAmount: number }) {
  const t = useTranslations("orders");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const { order, isPaid, paymentStatus, paidAt, activeInvoiceRef, deadline, currency } = useOrderPayment();
  const paymentStatusLabel = isPaid
    ? t("paymentStatuses.PAID")
    : KNOWN_PAYMENT_STATUSES.has(paymentStatus)
      ? t(`paymentStatuses.${paymentStatus}`)
      : order.paymentState ?? "—";
  return (
    <section className="rounded-lg border border-border bg-background p-5 shadow-sm sm:p-6">
      <div className="mb-4 flex items-center gap-2">
        <CreditCard aria-hidden="true" className="size-5 text-primary" />
        <h2 className="text-lg font-semibold">{t("paymentSummary.title")}</h2>
      </div>
      <dl className="space-y-3">
        <Row label={t("paymentSummary.status")} value={paymentStatusLabel} />
        {activeInvoiceRef && <div className="text-sm">
          <dt className="text-muted-foreground">{t("paymentSummary.invoiceCode")}</dt>
          <dd className="mt-1 break-all rounded border border-border px-2 py-2 font-mono text-xs leading-5">{activeInvoiceRef}</dd>
        </div>}
        {paidAt && <Row label={t("paymentSummary.paidAt")} value={formatDate(paidAt, intlLocale)} />}
        {!isPaid && normalizeOrderStatus(order.status) === "PENDING_PAYMENT" && <Row label={t("paymentSummary.deadline")} value={formatDate(deadline, intlLocale)} />}
      </dl>
      <Separator className="my-4" />
      <dl className="space-y-3">
        <Row label={t("paymentSummary.rentalAmount")} value={formatEquipmentListingRate(rentalAmount, currency)} />
        <Row label={t("paymentSummary.depositAmount")} value={formatEquipmentListingRate(depositAmount, currency)} />
        <div className="border-t border-border pt-3"><Row label={t("paymentSummary.totalAmount")} value={formatEquipmentListingRate(order.totalAmount, currency)} /></div>
      </dl>
    </section>
  );
}
