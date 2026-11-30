"use client";

import { Copy, CreditCard, LoaderCircle } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useOrderPayment } from "@/providers/order-payment-provider";
import { formatEquipmentListingRate } from "@/utils/inventory";
import { normalizeOrderStatus } from "@/utils/order-payment";

export function OrderPaymentPanel() {
  const t = useTranslations("orders");
  const router = useRouter();
  const {
    order, invoice, isPaid, isExpired, remainingSeconds,
    orderQuery, invoiceQuery, statusQuery, amount, currency,
  } = useOrderPayment();
  const startedAwaitingPayment = useRef(normalizeOrderStatus(order.status) === "PENDING_PAYMENT");
  useEffect(() => {
    if (isPaid && startedAwaitingPayment.current) {
      router.replace(`/orders/${encodeURIComponent(order.orderId)}/success`);
    }
  }, [isPaid, order.orderId, router]);
  if (normalizeOrderStatus(order.status) !== "PENDING_PAYMENT" || isPaid) return null;

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t("paymentPanel.copiedSuccess", { label }));
    } catch {
      toast.error(t("paymentPanel.copyError"));
    }
  }

  const countdown = remainingSeconds === null
    ? "--:--"
    : `${String(Math.floor(remainingSeconds / 60)).padStart(2, "0")}:${String(remainingSeconds % 60).padStart(2, "0")}`;
  const qrUrl = invoice?.qrUrl;
  const bank = invoice?.bank;
  const account = invoice?.account;
  const transferContent = invoice?.transferContent;

  return (
    <section className="mb-5 rounded-lg border border-border bg-background p-5 shadow-sm sm:p-6" id="payment-qr">
      <div className="mb-5 flex items-center gap-2">
        <CreditCard aria-hidden="true" className="size-5 text-primary" />
        <h2 className="text-lg font-semibold">{t("paymentPanel.title")}</h2>
      </div>
      <div className="mb-4 rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-foreground">
        <p className="font-semibold">{t("paymentPanel.approvalNoticeTitle")}</p>
        <p className="mt-1 leading-relaxed">
          {t("paymentPanel.approvalNoticeBody")}
        </p>
      </div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{t("paymentPanel.scanQrTitle")}</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("paymentPanel.scanQrSubtitle")}
          </p>
        </div>
        {!isPaid && !isExpired && (
          <div className="shrink-0 text-right">
            <p className="text-xs text-muted-foreground">{t("paymentPanel.timeRemaining")}</p>
            <p
              aria-live="off"
              className={`font-mono text-xl font-bold tabular-nums text-red-600`}
            >
              {remainingSeconds === 0 ? "00:00" : countdown}
            </p>
          </div>
        )}
      </div>

      {isExpired || remainingSeconds === 0 ? (
        <p
          className="border-t border-border py-4 text-sm text-muted-foreground"
          role="status"
        >
          {t("paymentPanel.expiredMessage")}
        </p>
      ) : orderQuery.isError && !orderQuery.data?.invoiceRef ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-4">
          <p className="text-sm text-muted-foreground">
            {t("paymentPanel.invoiceCheckError")}
          </p>
          <Button
            disabled={orderQuery.isFetching}
            onClick={() => void orderQuery.refetch()}
            size="sm"
            type="button"
            variant="secondary"
          >
            {t("paymentPanel.retry")}
          </Button>
        </div>
      ) : invoiceQuery.isError && !invoice ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-4">
          <p className="text-sm text-muted-foreground">
            {t("paymentPanel.qrLoadError")}
          </p>
          <Button
            disabled={invoiceQuery.isFetching}
            onClick={() => void invoiceQuery.refetch()}
            size="sm"
            type="button"
            variant="secondary"
          >
            {t("paymentPanel.retry")}
          </Button>
        </div>
      ) : invoice ? (
        <div className="grid gap-5 sm:grid-cols-[190px_minmax(0,1fr)]">
          <div className="flex min-h-[190px] items-center justify-center overflow-hidden rounded border border-border p-2">
            {qrUrl ? (
              <Image
                alt={t("paymentPanel.qrAlt")}
                height={180}
                src={qrUrl}
                unoptimized
                width={180}
              />
            ) : (
              <p className="px-3 text-center text-sm text-muted-foreground">
                {t("paymentPanel.noQr")}
              </p>
            )}
          </div>
          <div className="min-w-0">
            <dl className="space-y-3 text-sm">
              {bank && (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">{t("paymentPanel.bank")}</dt>
                  <dd className="text-right font-medium">{bank}</dd>
                </div>
              )}
              {account && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">{t("paymentPanel.accountNumber")}</dt>
                  <dd className="flex min-w-0 items-center gap-1 font-medium">
                    <span className="break-all text-right">{account}</span>
                    <Button
                      aria-label={t("paymentPanel.copyAccountNumberAria")}
                      onClick={() => void copy(account, t("paymentPanel.accountNumberCopyLabel"))}
                      size="icon"
                      type="button"
                      variant="ghost"
                    >
                      <Copy className="size-3.5" />
                    </Button>
                  </dd>
                </div>
              )}
              {transferContent && (
                <div>
                  <dt className="text-muted-foreground">
                    {t("paymentPanel.transferContent")}
                  </dt>
                  <dd className="mt-1 flex items-start justify-between gap-2 rounded border border-border px-2 py-1.5 font-medium">
                    <span className="break-all">{transferContent}</span>
                    <Button
                      aria-label={t("paymentPanel.copyTransferContentAria")}
                      onClick={() =>
                        void copy(transferContent, t("paymentPanel.transferContentCopyLabel"))
                      }
                      size="icon"
                      type="button"
                      variant="ghost"
                    >
                      <Copy className="size-3.5" />
                    </Button>
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-3 pt-3 font-semibold">
                <dt>{t("paymentPanel.amount")}</dt>
                <dd className="text-primary">
                  {formatEquipmentListingRate(amount, currency)}
                </dd>
              </div>
            </dl>
            {statusQuery.isError && (
              <p className="mt-3 text-xs text-muted-foreground">
                {t("paymentPanel.statusCheckError")}
              </p>
            )}
            {statusQuery.isFetching && !statusQuery.data && (
              <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                <LoaderCircle
                  aria-hidden="true"
                  className="size-3 animate-spin"
                />
                {t("paymentPanel.checkingPayment")}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div
          className="flex min-h-36 items-center justify-center gap-2 text-sm text-muted-foreground"
          role="status"
        >
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          {orderQuery.data?.invoiceRef
            ? t("paymentPanel.loadingInvoice")
            : t("paymentPanel.waitingInvoice")}
        </div>
      )}
    </section>
  );
}
