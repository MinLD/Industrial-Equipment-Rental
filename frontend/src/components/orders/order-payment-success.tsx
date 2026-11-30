"use client";

import { Check, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";

import { SuccessIllustration } from "@/components/illustrations/success-illustration";
import { Button } from "@/components/ui/button";
import { getIntlLocale } from "@/i18n/locales";
import { useOrderPayment } from "@/providers/order-payment-provider";
import { formatEquipmentListingRate } from "@/utils/inventory";
import { normalizeOrderStatus } from "@/utils/order-payment";

function formatConfirmationDeadline(value: string | null | undefined, intlLocale: string) {
  if (!value) return null;
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(intlLocale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

export function OrderPaymentSuccess() {
  const t = useTranslations("orders");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const { order, amount, currency, needsOrderSync } = useOrderPayment();
  const awaitingHandover = normalizeOrderStatus(order.status) === "AWAITING_HANDOVER";
  const formattedDeadline = formatConfirmationDeadline(order.supplierConfirmationDeadline, intlLocale);

  return (
    <section aria-labelledby="payment-success-title" className="rounded-lg border border-border bg-background px-5 py-8 text-center shadow-sm sm:px-8 sm:py-10">
      <div className="mx-auto mb-4 w-56 max-w-full"><SuccessIllustration /></div>
      <div aria-live="polite" role="status">
        <h1 className="text-xl font-bold sm:text-2xl" id="payment-success-title">
          {needsOrderSync
            ? t("paymentSuccess.titleSyncing")
            : awaitingHandover
              ? t("paymentSuccess.titleConfirmed")
              : t("paymentSuccess.titlePaid")}
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-muted-foreground">
          {needsOrderSync
            ? t("paymentSuccess.descSyncing")
            : awaitingHandover
              ? t("paymentSuccess.descConfirmed")
              : formattedDeadline
                ? t("paymentSuccess.descWithDeadline", { deadline: formattedDeadline })
                : t("paymentSuccess.descDefault")}
        </p>
        {!needsOrderSync && !awaitingHandover && formattedDeadline && (
          <div className="mt-2.5">
            <span className="inline-block rounded-full border border-warning/30 bg-warning/10 px-3 py-1 text-xs font-medium text-foreground">
              {t("paymentSuccess.deadlineBadge", { deadline: formattedDeadline })}
            </span>
          </div>
        )}
        <p className="mt-4 inline-flex items-center justify-center gap-2 text-sm font-medium">
          {needsOrderSync
            ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin text-primary motion-reduce:animate-none" />
            : <Check aria-hidden="true" className="size-4 text-primary" />}
          {needsOrderSync
            ? t("paymentSuccess.statusSyncing")
            : awaitingHandover
              ? t("paymentSuccess.statusAwaitingHandover")
              : t("paymentSuccess.statusAwaitingConfirmation")}
        </p>
      </div>
      <p className="mt-4 text-sm">
        <span className="text-muted-foreground">{t("paymentSuccess.orderCodePrefix")}</span>
        <span className="font-semibold">{order.orderCode ?? order.orderId}</span>
        <span aria-hidden="true" className="mx-2 text-muted-foreground">·</span>
        <span className="font-semibold">{formatEquipmentListingRate(amount, currency)}</span>
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button asChild><Link href={`/orders/${encodeURIComponent(order.orderId)}`}>{t("paymentSuccess.viewOrderDetail")}</Link></Button>
        <Button asChild variant="secondary"><Link href="/orders">{t("paymentSuccess.myOrders")}</Link></Button>
      </div>
    </section>
  );
}
