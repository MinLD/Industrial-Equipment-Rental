import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  Package,
  UserRound,
} from "lucide-react";

import { ErrorState } from "@/components/error-state";
import { PageRefreshButton } from "@/components/ui/page-refresh-button";
import { OrderDetailHeader } from "@/components/orders/order-detail-header";
import { OrderPaymentPanel } from "@/components/orders/order-payment-panel";
import { OrderPaymentSummary } from "@/components/orders/order-payment-summary";
import { RenterItemActions } from "@/components/orders/renter-item-actions";
import { MediaThumbnailList } from "@/components/media/media-thumbnail-list";
import { OrderPaymentProvider } from "@/providers/order-payment-provider";
import { Container } from "@/components/layout/container";
import { ProductImage } from "@/components/products/product-image";
import { Button } from "@/components/ui/button";
import { API_ENDPOINTS } from "@/config/api-endpoints";
import { getIntlLocale } from "@/i18n/locales";
import { serverApiJson, serverApiResult } from "@/services/server-api";
import { getCurrentUser } from "@/services/session-service";
import type { Invoice, RenterOrderDetail } from "@/types/checkout";
import { formatEquipmentListingRate } from "@/utils/inventory";
import { withReturnTo } from "@/utils/return-to";
import { getOrderPaymentSnapshot } from "@/utils/order-payment";

const KNOWN_ITEM_STATUSES = new Set([
  "PENDING_PAYMENT",
  "PENDING_SUPPLIER_CONFIRMATION",
  "AWAITING_HANDOVER",
  "IN_RENTAL",
  "PENDING_SETTLEMENT",
  "COMPLETED",
  "REJECTED",
  "EXPIRED",
  "CANCELLED",
  "PAID",
]);

function formatDate(value: string | null | undefined, intlLocale: string, withTime = false) {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(intlLocale, {
    dateStyle: "medium",
    ...(withTime ? { timeStyle: "short" as const } : {}),
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

function getItemName(
  item: NonNullable<
    NonNullable<RenterOrderDetail["subOrders"]>[number]["items"]
  >[number],
  fallbackName: string,
) {
  return (
    item.name?.trim() ||
    [item.listing?.brandName, item.listing?.model].filter(Boolean).join(" ") ||
    fallbackName
  );
}

function maskAccountNumber(value: string | null | undefined) {
  if (!value) return "—";
  return value.length <= 4
    ? value
    : `${"•".repeat(Math.min(value.length - 4, 8))}${value.slice(-4)}`;
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="max-w-[68%] break-words text-right font-medium">
        {value}
      </dd>
    </div>
  );
}

export default async function RenterOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [t, locale, { id }] = await Promise.all([
    getTranslations("orders"),
    getLocale(),
    params,
  ]);
  const intlLocale = getIntlLocale(locale);
  const getStatusLabel = (status: string) =>
    KNOWN_ITEM_STATUSES.has(status) ? t(`statuses.${status}`) : status;
  const href = `/orders/${encodeURIComponent(id)}`;
  const user = await getCurrentUser();
  if (!user) redirect(withReturnTo("/login", href));

  const result = await serverApiResult(() =>
    serverApiJson<RenterOrderDetail>(
      API_ENDPOINTS.backend.rental.order(id),
      t("detail.loadError"),
    ),
  );
  if (!result.success) {
    return (
      <Container className="py-12">
        <ErrorState
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <PageRefreshButton />
              <Button asChild size="sm" variant="secondary">
                <Link href="/orders">{t("detail.backToList")}</Link>
              </Button>
            </div>
          }
          description={t("detail.errorDescription")}
          title={t("detail.errorTitle")}
        />
      </Container>
    );
  }

  const order = result.data;
  const currency = order.currency ?? "VND";
  const orderStatus = order.status?.toUpperCase() ?? "";
  const paymentState = order.paymentState?.toUpperCase() ?? "";
  const isPendingPayment =
    orderStatus === "PENDING_PAYMENT" && paymentState === "PENDING";
  const subOrders = order.subOrders ?? [];
  const invoiceResult =
    isPendingPayment && order.invoiceRef
      ? await serverApiResult(() =>
          serverApiJson<Invoice>(
            API_ENDPOINTS.backend.payment.invoice(order.invoiceRef!),
            t("detail.invoiceLoadError"),
          ),
        )
      : null;
  const initialInvoice = invoiceResult?.success ? invoiceResult.data : null;
  const paymentOrder = getOrderPaymentSnapshot(order);

  return (
    <div className="flex-1 bg-[#f5f7fa] py-6 sm:py-8">
      <OrderPaymentProvider initialOrder={paymentOrder} initialInvoice={initialInvoice} key={order.orderId}>
        <Container className="max-w-5xl">
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <nav
              aria-label={t("detail.breadcrumbAria")}
              className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
            >
              <Link className="hover:text-primary" href="/">
                {t("detail.breadcrumbHome")}
              </Link>
              <span>/</span>
              <Link className="hover:text-primary" href="/orders">
                {t("detail.breadcrumbOrders")}
              </Link>
              <span>/</span>
              <span className="text-foreground">
                {order.orderCode ?? order.orderId}
              </span>
            </nav>
          </div>

          <OrderDetailHeader createdAtLabel={formatDate(order.createdAt, intlLocale, true)} />
          <OrderPaymentPanel />

          {order.refundState === "REQUESTED" && (
            <div className="mb-5 flex items-start gap-3 rounded-lg border border-secondary/30 bg-secondary/10 p-4 text-foreground shadow-sm">
              <Info className="mt-0.5 size-5 shrink-0 text-secondary" />
              <div className="text-sm space-y-1">
                <h3 className="font-semibold text-foreground">{t("detail.refundRequestedTitle")}</h3>
                <p className="text-foreground">
                  {t("detail.refundRequestedBodyBefore")}
                  {order.refundedAmount ? (
                    <>
                      {" "}
                      (
                      <strong className="font-semibold text-foreground">
                        {formatEquipmentListingRate(order.refundedAmount, currency)}
                      </strong>
                      )
                    </>
                  ) : null}
                  {t("detail.refundRequestedBodyAfter")}
                </p>
                {order.refundAccount && (
                  <p className="text-xs text-foreground">
                    {t("detail.refundAccountLabel", {
                      bankCode: order.refundAccount.bankCode ?? "—",
                      accountNumber: maskAccountNumber(order.refundAccount.accountNumber),
                      holderName: order.refundAccount.accountHolderName ?? "—",
                    })}
                  </p>
                )}
              </div>
            </div>
          )}

          {(order.refundState === "PENDING_TRANSFER" || order.refundState === "PENDING") && (
            <div className="mb-5 flex items-start gap-3 rounded-lg border border-warning/30 bg-warning/10 p-4 text-foreground shadow-sm">
              <Clock className="mt-0.5 size-5 shrink-0 text-warning" />
              <div className="text-sm space-y-1">
                <h3 className="font-semibold text-foreground">{t("detail.refundPendingTitle")}</h3>
                <p className="text-foreground">
                  {t("detail.refundPendingBody")}
                </p>
                {order.refundAccount && (
                  <p className="text-xs text-foreground">
                    {t("detail.refundAccountLabel", {
                      bankCode: order.refundAccount.bankCode ?? "—",
                      accountNumber: maskAccountNumber(order.refundAccount.accountNumber),
                      holderName: order.refundAccount.accountHolderName ?? "—",
                    })}
                  </p>
                )}
              </div>
            </div>
          )}

          {(order.refundState === "COMPLETED" || order.refundState === "REFUNDED") && (
            <div className="mb-5 flex items-start gap-3 rounded-lg border border-success/30 bg-success/10 p-4 text-foreground shadow-sm">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
              <div className="text-sm space-y-1">
                <h3 className="font-semibold text-foreground">{t("detail.refundCompletedTitle")}</h3>
                <p className="text-foreground">
                  {t("detail.refundCompletedBodyBefore")}
                  <strong className="font-semibold text-foreground">
                    {formatEquipmentListingRate(order.refundedAmount || 0, currency)}
                  </strong>
                  {t("detail.refundCompletedBodyAfter")}
                </p>
                {order.refundAccount && (
                  <p className="text-xs text-foreground">
                    {t("detail.refundAccountLabel", {
                      bankCode: order.refundAccount.bankCode ?? "—",
                      accountNumber: maskAccountNumber(order.refundAccount.accountNumber),
                      holderName: order.refundAccount.accountHolderName ?? "—",
                    })}
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="grid scroll-mt-36 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]" id="order-details">
            <div className="space-y-5">
              <section className="rounded-lg border border-border bg-background p-5 shadow-sm sm:p-6">
                <div className="mb-4 flex items-center gap-2">
                  <Package aria-hidden="true" className="size-5 text-primary" />
                  <h2 className="text-lg font-semibold">{t("detail.equipmentSectionTitle")}</h2>
                </div>
                {subOrders.length ? (
                  <div className="space-y-5">
                    {subOrders.map((subOrder) => (
                      <div
                        className="space-y-1"
                        key={subOrder.subOrderId}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/40 px-4 py-3 text-sm">
                          <span className="font-medium">
                            {subOrder.subOrderCode
                              ? t("detail.subOrderWithCode", { code: subOrder.subOrderCode })
                              : t("detail.subOrderDefault")}
                          </span>
                          <span className="text-muted-foreground">
                            {getStatusLabel(subOrder.status)}
                          </span>
                        </div>
                        <ul className="divide-y divide-border">
                          {(subOrder.items ?? []).map((item) => {
                            const name = getItemName(item, t("detail.defaultEquipmentName"));
                            const imageSrc = item.listing?.thumbnailMediaId
                              ? `/api/v1/media/${encodeURIComponent(item.listing.thumbnailMediaId)}/content`
                              : null;
                            const listingId =
                              item.equipmentListingId ||
                              item.listing?.equipmentListingId ||
                              item.listing?.id;
                            const productHref = listingId
                              ? `/products/${encodeURIComponent(listingId)}`
                              : null;
                            return (
                              <li
                                className="flex gap-4 py-4"
                                key={item.rentalItemId}
                              >
                                {productHref ? (
                                  <Link
                                    className="relative size-20 shrink-0 overflow-hidden rounded border border-border bg-background transition-opacity hover:opacity-90 sm:size-24"
                                    href={productHref}
                                    title={t("detail.viewDetailTitle", { name })}
                                  >
                                    <ProductImage
                                      compact
                                      name={name}
                                      role="thumbnail"
                                      sizes="96px"
                                      src={imageSrc}
                                    />
                                  </Link>
                                ) : (
                                  <div className="relative size-20 shrink-0 overflow-hidden rounded border border-border bg-background sm:size-24">
                                    <ProductImage
                                      compact
                                      name={name}
                                      role="thumbnail"
                                      sizes="96px"
                                      src={imageSrc}
                                    />
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div>
                                      {productHref ? (
                                        <Link
                                          className="transition-colors hover:text-primary"
                                          href={productHref}
                                        >
                                          <h3 className="font-semibold">{name}</h3>
                                        </Link>
                                      ) : (
                                        <h3 className="font-semibold">{name}</h3>
                                      )}
                                      <p className="mt-1 text-sm text-muted-foreground">
                                        {item.listing?.equipmentTypeName
                                          ? `${item.listing.equipmentTypeName} · `
                                          : ""}
                                        {t("detail.quantityUnits", { quantity: item.quantity })}
                                      </p>
                                    </div>
                                    <span className="text-xs font-medium text-muted-foreground">
                                      {getStatusLabel(item.status)}
                                    </span>
                                  </div>
                                  <p className="mt-2 flex items-center gap-1 text-sm text-muted-foreground">
                                    <CalendarDays
                                      aria-hidden="true"
                                      className="size-4"
                                    />
                                    {formatDate(item.startDate, intlLocale)} –{" "}
                                    {formatDate(item.endDate, intlLocale)} ·{" "}
                                    {t("detail.rentalDays", { days: item.rentalDays })}
                                  </p>
                                  {item.rejectReason && (
                                    <p className="mt-2 text-sm text-red-600">
                                      {t("detail.rejectReason", { reason: item.rejectReason })}
                                    </p>
                                  )}
                                  {item.handover?.actualHandoverAt && (
                                    <div className="mt-2 space-y-1.5">
                                      <p className="text-sm text-muted-foreground">
                                        {t("detail.handedOverAt", {
                                          date: formatDate(item.handover.actualHandoverAt, intlLocale, true),
                                        })}
                                        {item.handover.renterAcknowledgedAt
                                          ? t("detail.renterAcknowledged")
                                          : ""}
                                      </p>
                                      {/* Ảnh bàn giao đính kèm */}
                                      {(() => {
                                        const handoverRecord = item.handover as unknown as Record<string, unknown> | null;
                                        const units = Array.isArray(handoverRecord?.units) ? handoverRecord.units : [];
                                        const mediaIds = Array.isArray(handoverRecord?.mediaIds) ? (handoverRecord.mediaIds as string[]) : [];
                                        const unitMediaIds = units.flatMap((u) => {
                                          if (u && typeof u === "object" && "mediaIds" in u && Array.isArray((u as { mediaIds?: string[] }).mediaIds)) {
                                            return (u as { mediaIds: string[] }).mediaIds;
                                          }
                                          return [];
                                        });
                                        const handoverPhotos: string[] = mediaIds.length > 0 ? mediaIds : unitMediaIds;
                                        if (!handoverPhotos.length) return null;
                                        return (
                                          <MediaThumbnailList
                                            mediaIds={handoverPhotos}
                                            size="sm"
                                            title={t("detail.handoverPhotosTitle")}
                                          />
                                        );
                                      })()}
                                    </div>
                                  )}
                                  {item.refund &&
                                    item.refund.state !== "NONE" && (
                                      <div className="mt-2.5 rounded-md border border-border bg-muted/40 p-2.5 text-xs space-y-1">
                                        <div className="flex items-center justify-between font-semibold">
                                          <span>
                                            {item.refund.kind === "FULL_REFUND"
                                              ? t("detail.refundKindFull")
                                              : t("detail.refundKindDeposit")}
                                          </span>
                                          <span
                                            className={
                                              item.refund.state === "COMPLETED"
                                                ? "text-foreground font-semibold"
                                                : "text-foreground font-semibold"
                                            }
                                          >
                                            {item.refund.state === "COMPLETED"
                                              ? t("detail.refundItemCompleted")
                                              : t("detail.refundItemPending")}
                                          </span>
                                        </div>
                                        {item.refund.refundAmount != null && (
                                          <div className="text-muted-foreground">
                                            {t("detail.refundAmountLabel")}{" "}
                                            <strong className="text-foreground">
                                              {formatEquipmentListingRate(
                                                item.refund.refundAmount,
                                                currency,
                                              )}
                                            </strong>
                                          </div>
                                        )}
                                        {item.refund.refundedAt && (
                                          <div className="text-muted-foreground">
                                            {t("detail.refundedAtLabel", {
                                              date: formatDate(item.refund.refundedAt, intlLocale, true),
                                            })}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                                    <span>
                                      {t("detail.rateSummary", {
                                        rate: formatEquipmentListingRate(item.dailyRate, currency),
                                        quantity: item.quantity,
                                        days: item.rentalDays,
                                      })}
                                    </span>
                                    <span className="font-semibold">
                                      {t("detail.rentalFeePrefix")}{" "}
                                      {formatEquipmentListingRate(
                                        item.rentalAmount,
                                        currency,
                                      )}
                                    </span>
                                    <span className="text-muted-foreground">
                                      {t("detail.depositPrefix")}{" "}
                                      {formatEquipmentListingRate(
                                        item.depositAmount,
                                        currency,
                                      )}
                                    </span>
                                  </div>
                                  <RenterItemActions
                                    currency={currency}
                                    handover={item.handover}
                                    itemId={item.rentalItemId}
                                    itemName={name}
                                    itemStatus={item.status}
                                    orderId={order.orderId}
                                    returnRequests={item.returnRequests}
                                    reviewStatus={item.reviewStatus}
                                    settlement={item.settlement}
                                    startDate={item.startDate}
                                    units={item.units}
                                  />
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-6 text-sm text-muted-foreground">
                    {t("detail.noEquipmentInfo")}
                  </p>
                )}
              </section>

              <section className="rounded-lg border border-border bg-background p-5 shadow-sm sm:p-6">
                <div className="mb-4 flex items-center gap-2">
                  <MapPin aria-hidden="true" className="size-5 text-primary" />
                  <h2 className="text-lg font-semibold">
                    {t("detail.deliverySectionTitle")}
                  </h2>
                </div>
                <dl className="space-y-3">
                  <InfoRow
                    label={t("detail.deliveryMethod")}
                    value={order.delivery?.method ?? t("detail.deliveryMethodDefault")}
                  />
                  <InfoRow
                    label={t("detail.recipientName")}
                    value={order.delivery?.recipientName ?? "—"}
                  />
                  <InfoRow
                    label={t("detail.recipientPhone")}
                    value={order.delivery?.recipientPhone ?? "—"}
                  />
                  <InfoRow
                    label={t("detail.deliveryAddress")}
                    value={order.delivery?.address ?? "—"}
                  />
                  {order.delivery?.note && (
                    <InfoRow label={t("detail.deliveryNote")} value={order.delivery.note} />
                  )}
                </dl>
              </section>
            </div>

            <aside className="space-y-5 lg:sticky lg:top-[calc(var(--site-header-height,8rem)+1.5rem)] lg:max-h-[calc(100dvh-var(--site-header-height,8rem)-3rem)] lg:overflow-y-auto">
              <OrderPaymentSummary rentalAmount={order.totalRentalAmount} depositAmount={order.totalDepositAmount} />

              {order.refundAccount && (
                <section className="rounded-lg border border-border bg-background p-5 shadow-sm sm:p-6">
                  <div className="mb-4 flex items-center gap-2">
                    <UserRound
                      aria-hidden="true"
                      className="size-5 text-primary"
                    />
                    <h2 className="text-lg font-semibold">
                      {t("detail.refundAccountSectionTitle")}
                    </h2>
                  </div>
                  <dl className="space-y-3">
                    <InfoRow
                      label={t("detail.bankLabel")}
                      value={order.refundAccount.bankCode ?? "—"}
                    />
                    <InfoRow
                      label={t("detail.accountNumberLabel")}
                      value={maskAccountNumber(order.refundAccount.accountNumber)}
                    />
                    <InfoRow
                      label={t("detail.accountHolderLabel")}
                      value={order.refundAccount.accountHolderName ?? "—"}
                    />
                  </dl>
                </section>
              )}
            </aside>
          </div>
        </Container>
      </OrderPaymentProvider>
    </div>
  );
}
