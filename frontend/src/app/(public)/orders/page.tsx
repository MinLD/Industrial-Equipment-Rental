import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import { ErrorState } from "@/components/error-state";
import { EmptyState } from "@/components/empty-state";
import { NoResultsIllustration } from "@/components/illustrations/no-results-illustration";
import { OrderCancelAction } from "@/components/orders/order-cancel-action";
import { OrderPaymentUpdates } from "@/components/orders/order-payment-updates";
import { Container } from "@/components/layout/container";
import { ProductImage } from "@/components/products/product-image";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { API_ENDPOINTS } from "@/config/api-endpoints";
import { getIntlLocale } from "@/i18n/locales";
import { serverApiJson, serverApiResult } from "@/services/server-api";
import { getCurrentUser } from "@/services/session-service";
import type { RenterOrdersPage } from "@/types/checkout";
import { formatEquipmentListingRate } from "@/utils/inventory";
import { withReturnTo } from "@/utils/return-to";
import { RenterReviewAction } from "@/components/reviews/renter-review-action";
import { OrderStatusBadge } from "@/components/own/orders/order-status-badge";
import { RenterOrderSortSelect } from "@/components/orders/renter-order-sort-select";
import { normalizeRentalSort } from "@/lib/validations/rental-sort";
import { renterOrdersHref as statusHref } from "@/utils/renter-orders";

const ORDER_STATUS_VALUES = [
  "PENDING_PAYMENT",
  "PAID",
  "AWAITING_HANDOVER",
  "IN_RENTAL",
  "PENDING_SETTLEMENT",
  "COMPLETED",
  "CANCELLED",
] as const;

const PAGE_SIZE = 20;

function formatCreatedAt(value: string, intlLocale: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(intlLocale, { dateStyle: "medium", timeZone: "Asia/Ho_Chi_Minh" }).format(date);
}

function formatRentalPeriod(startDate: string, endDate: string, intlLocale: string) {
  const format = (value: string) => {
    const date = new Date(`${value}T00:00:00`);
    return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(intlLocale, { dateStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(date);
  };
  return `${format(startDate)} – ${format(endDate)}`;
}

export default async function RenterOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [t, locale, params] = await Promise.all([
    getTranslations("orders"),
    getLocale(),
    searchParams,
  ]);
  const intlLocale = getIntlLocale(locale);
  const selectedSort = normalizeRentalSort(params.sort);
  const selectedStatus = typeof params.status === "string" && (ORDER_STATUS_VALUES as readonly string[]).includes(params.status)
    ? (params.status as (typeof ORDER_STATUS_VALUES)[number])
    : null;
  const selectedRefundState = typeof params.refundState === "string" && ["REQUESTED", "PENDING_TRANSFER", "COMPLETED", "PENDING", "REFUNDED"].includes(params.refundState)
    ? params.refundState
    : null;
  const requestedPage = typeof params.page === "string" ? Number(params.page) : 1;
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const user = await getCurrentUser();
  if (!user) redirect(withReturnTo("/login", statusHref(selectedStatus, selectedRefundState, page, selectedSort)));

  const result = await serverApiResult(() => serverApiJson<RenterOrdersPage>(
    API_ENDPOINTS.backend.rental.ordersList({
      page,
      pageSize: PAGE_SIZE,
      status: selectedStatus ?? undefined,
      refundState: selectedRefundState ?? undefined,
      sort: selectedSort,
    }),
    t("list.loadError"),
    { cache: "no-store" },
  ));
  if (!result.success) {
    return (
      <Container className="flex-1 py-12">
        <ErrorState
          action={<Button asChild><Link href={statusHref(selectedStatus, selectedRefundState, page, selectedSort)}>{t("list.retry")}</Link></Button>}
          description={t("list.errorDescription")}
          title={t("list.errorTitle")}
        />
      </Container>
    );
  }

  // The orders list response already contains product names, thumbnails, dates and quantities.
  // Render it directly instead of issuing one detail request per order.
  const orders = result.data.items ?? [];

  const totalPages = Math.max(1, result.data.totalPages || 1);
  const currentLabel = selectedRefundState
    ? (selectedRefundState === "COMPLETED" || selectedRefundState === "REFUNDED")
      ? t("list.refundCompleted")
      : (selectedRefundState === "PENDING_TRANSFER" || selectedRefundState === "PENDING")
        ? t("list.refundPendingTransfer")
        : selectedRefundState === "REQUESTED"
          ? t("list.refundRequested")
          : selectedRefundState
    : selectedStatus
      ? t(`statuses.${selectedStatus}`)
      : t("list.all");

  return (
    <div className="flex-1 bg-[#f5f7fa] py-6 sm:py-8">
      <OrderPaymentUpdates />
      <Container className="max-w-5xl">
        <nav aria-label={t("list.breadcrumbAria")} className="mb-5 text-xs text-muted-foreground">
          <Link className="hover:text-primary" href="/">{t("list.breadcrumbHome")}</Link> / <span className="text-foreground">{t("list.title")}</span>
        </nav>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{t("list.title")}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{t("list.description")}</p>
          </div>
          <RenterOrderSortSelect value={selectedSort} />
        </div>

        <nav aria-label={t("list.filterAria")} className="mb-4 flex gap-2 overflow-x-auto pb-2">
          <Link
            aria-current={!selectedStatus && !selectedRefundState ? "page" : undefined}
            className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${!selectedStatus && !selectedRefundState ? "border-primary bg-hover-accent text-hover-accent-foreground" : "border-border bg-background hover:bg-hover-accent hover:text-hover-accent-foreground"}`}
            href={statusHref(null, null, 1, selectedSort)}
          >
            {t("list.all")}
          </Link>
          <Link
            aria-current={selectedRefundState === "REQUESTED" ? "page" : undefined}
            className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${selectedRefundState === "REQUESTED" ? "border-secondary/30 bg-secondary/10 text-foreground font-semibold" : "border-border bg-background hover:bg-hover-accent hover:text-hover-accent-foreground"}`}
            href={statusHref(null, "REQUESTED", 1, selectedSort)}
          >
            {t("list.refundRequestedShort")}
          </Link>
          <Link
            aria-current={selectedRefundState === "PENDING_TRANSFER" || selectedRefundState === "PENDING" ? "page" : undefined}
            className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${selectedRefundState === "PENDING_TRANSFER" || selectedRefundState === "PENDING" ? "border-warning/30 bg-warning/10 text-foreground font-semibold" : "border-border bg-background hover:bg-hover-accent hover:text-hover-accent-foreground"}`}
            href={statusHref(null, "PENDING_TRANSFER", 1, selectedSort)}
          >
            {t("list.refundPendingTransfer")}
          </Link>
          <Link
            aria-current={selectedRefundState === "COMPLETED" || selectedRefundState === "REFUNDED" ? "page" : undefined}
            className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${selectedRefundState === "COMPLETED" || selectedRefundState === "REFUNDED" ? "border-success/30 bg-success/10 text-foreground font-semibold" : "border-border bg-background hover:bg-hover-accent hover:text-hover-accent-foreground"}`}
            href={statusHref(null, "COMPLETED", 1, selectedSort)}
          >
            {t("list.refundCompleted")}
          </Link>
          {ORDER_STATUS_VALUES.map((statusValue) => (
            <Link
              aria-current={selectedStatus === statusValue ? "page" : undefined}
              className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${selectedStatus === statusValue ? "border-primary bg-hover-accent text-hover-accent-foreground" : "border-border bg-background hover:bg-hover-accent hover:text-hover-accent-foreground"}`}
              href={statusHref(statusValue, null, 1, selectedSort)}
              key={statusValue}
            >
              {t(`statuses.${statusValue}`)}
            </Link>
          ))}
        </nav>

        <section aria-label={t("list.sectionAria", { label: currentLabel })} className="space-y-4">
          {orders.length === 0 ? (
            <EmptyState
              action={selectedStatus
                ? <Button asChild variant="secondary"><Link href={statusHref(null, null, 1, selectedSort)}>{t("list.viewAllOrders")}</Link></Button>
                : <Button asChild><Link href="/search">{t("list.findEquipment")}</Link></Button>}
              className="min-h-[300px] gap-3 rounded-lg border border-border bg-background px-5 py-10"
              description={selectedStatus ? t("list.emptyFilteredDescription") : t("list.emptyDescription")}
              illustration={<NoResultsIllustration />}
              title={selectedStatus ? t("list.emptyFilteredTitle", { label: currentLabel }) : t("list.emptyTitle")}
            />
          ) : orders.map((order) => {
            const items = order.items ?? [];
            const pending = order.status === "PENDING_PAYMENT";
            const waitingConfirmation = order.status === "PAID";
            return (
              <article className="overflow-hidden rounded-lg border border-border bg-background shadow-sm" key={order.orderId}>
                <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <span className="font-semibold">{t("list.orderCodePrefix", { code: order.orderCode ?? order.orderId })}</span>
                    <span className="text-muted-foreground">{formatCreatedAt(order.createdAt, intlLocale)}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {(order.refundState === "COMPLETED" || order.refundState === "REFUNDED") && (
                      <Badge variant="success">
                        {order.refundedAmount
                          ? t("list.refundCompletedWithAmount", { amount: formatEquipmentListingRate(order.refundedAmount, order.currency) })
                          : t("list.refundCompleted")}
                      </Badge>
                    )}
                    {(order.refundState === "PENDING_TRANSFER" || order.refundState === "PENDING") && (
                      <Badge variant="warning">
                        {t("list.refundPendingTransfer")}
                      </Badge>
                    )}
                    {order.refundState === "REQUESTED" && (
                      <Badge variant="muted">
                        {t("list.refundRequested")}
                      </Badge>
                    )}
                    <OrderStatusBadge status={order.status} />
                  </div>
                </header>

                <div className="divide-y divide-border px-4 sm:px-5">
                  {items.length ? items.map((item) => {
                    const name = item.name?.trim() || t("list.defaultEquipmentName");
                    const imageSrc = item.thumbnailMediaId
                      ? `/api/v1/media/${encodeURIComponent(item.thumbnailMediaId)}/content`
                      : null;
                    const listingId = item.equipmentListingId;
                    const productHref = listingId ? `/products/${encodeURIComponent(listingId)}` : null;
                    return (
                      <div className="flex items-center gap-3 py-4" key={item.rentalItemId}>
                        {productHref ? (
                          <Link
                            className="relative size-16 shrink-0 overflow-hidden rounded border border-border bg-background transition-opacity hover:opacity-90 sm:size-20"
                            href={productHref}
                            title={t("list.viewDetailTitle", { name })}
                          >
                            <ProductImage compact name={name} role="thumbnail" sizes="80px" src={imageSrc} />
                          </Link>
                        ) : (
                          <div className="relative size-16 shrink-0 overflow-hidden rounded border border-border bg-background sm:size-20">
                            <ProductImage compact name={name} role="thumbnail" sizes="80px" src={imageSrc} />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 text-sm">
                          {productHref ? (
                            <Link
                              className="line-clamp-2 font-semibold transition-colors hover:text-primary"
                              href={productHref}
                            >
                              {name}
                            </Link>
                          ) : (
                            <p className="line-clamp-2 font-semibold">{name}</p>
                          )}
                          <p className="mt-1 text-xs text-muted-foreground">
                            {t("list.itemQuantityPeriod", {
                              quantity: item.quantity,
                              period: formatRentalPeriod(item.startDate, item.endDate, intlLocale),
                            })}
                          </p>
                        </div>
                        <div className="shrink-0">
                          <RenterReviewAction
                            itemId={item.rentalItemId}
                            itemName={name}
                            itemStatus={item.status}
                            orderId={order.orderId}
                            reviewStatus={item.reviewStatus}
                          />
                        </div>
                      </div>
                    );
                  }) : (
                    <div className="py-4 text-sm text-muted-foreground">{t("list.itemCountInOrder", { count: order.itemCount })}</div>
                  )}
                </div>

                <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-4 sm:px-5">
                  <p className="text-sm">{t("list.totalLabel")} <strong className="ml-2 text-base text-primary">{formatEquipmentListingRate(order.totalAmount, order.currency ?? "VND")}</strong></p>
                  <div className="flex flex-wrap gap-2">
                    {pending && <Button asChild size="sm"><Link href={`/orders/${encodeURIComponent(order.orderId)}`}>{t("list.payNow")}</Link></Button>}
                    {(waitingConfirmation || pending) && <OrderCancelAction orderId={order.orderId} />}
                    <Button asChild size="sm" variant="secondary"><Link href={`/orders/${encodeURIComponent(order.orderId)}`}>{t("list.viewDetails")}</Link></Button>
                  </div>
                </footer>
              </article>
            );
          })}
        </section>

        {totalPages > 1 && (
          <div className="mt-5 flex items-center justify-center gap-3">
            <Button asChild disabled={page <= 1} size="sm" variant="secondary">
              <Link aria-disabled={page <= 1} href={statusHref(selectedStatus, selectedRefundState, Math.max(1, page - 1), selectedSort)}>{t("list.prev")}</Link>
            </Button>
            <span className="text-sm text-muted-foreground">{t("list.pageOf", { page, totalPages })}</span>
            <Button asChild disabled={page >= totalPages} size="sm" variant="secondary">
              <Link aria-disabled={page >= totalPages} href={statusHref(selectedStatus, selectedRefundState, Math.min(totalPages, page + 1), selectedSort)}>{t("list.next")}</Link>
            </Button>
          </div>
        )}
      </Container>
    </div>
  );
}
