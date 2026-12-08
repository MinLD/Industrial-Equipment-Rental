"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  MapPin,
  Minus,
  Plus,
  ShoppingBasket,
  Store,
  Trash2,
} from "lucide-react";
import { Container } from "@/components/layout/container";
import { HomeLink } from "@/components/layout/home-link";
import { ErrorState } from "@/components/error-state";
import { ProductImage } from "@/components/products/product-image";
import { Button } from "@/components/ui/button";
import { EmptyCartIllustration } from "@/components/illustrations/empty-cart-illustration";
import { formatDate } from "@/i18n/format";
import { getIntlLocale } from "@/i18n/locales";
import { useCart } from "@/providers/cart-provider";
import type { CartItem } from "@/types/cart";
import { addDays, maxStartDate } from "@/utils/cart";
import { getRentalDayCount, getTodayRentalDate } from "@/utils/product-detail";
import { cn } from "@/utils/cn";

function formatRate(
  amount: number | null | undefined,
  currency: string | null | undefined,
  intlLocale: "vi-VN" | "en-US",
) {
  if (amount == null || !Number.isFinite(amount)) return "—";
  if (currency) {
    try {
      return new Intl.NumberFormat(intlLocale, {
        style: "currency",
        currency,
        currencyDisplay: "code",
      }).format(amount);
    } catch {
      // Fallback for non-ISO API currency codes
    }
  }
  return `${new Intl.NumberFormat(intlLocale).format(amount)}${currency ? ` ${currency}` : ""}`;
}

function formatIsoRentalDate(
  value: string,
  locale: string,
  fallback: string,
) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return fallback;
  const formatted = formatDate(`${value}T00:00:00Z`, locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  });
  return formatted || fallback;
}

function CartRow({
  item,
  selected,
  onSelect,
}: {
  item: CartItem;
  selected: boolean;
  onSelect: () => void;
}) {
  const t = useTranslations("cart.row");
  const tProvider = useTranslations("cart.provider");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const { busy, updateQuantity, updateDates, removeItem } = useCart();
  const [start, setStart] = useState(item.expectedStartDate);
  const [end, setEnd] = useState(item.expectedEndDate);
  const [dateError, setDateError] = useState<string | null>(null);
  const [prevQuantity, setPrevQuantity] = useState(item.quantity);
  const [qtyInput, setQtyInput] = useState(String(item.quantity));

  if (item.quantity !== prevQuantity) {
    setPrevQuantity(item.quantity);
    setQtyInput(String(item.quantity));
  }

  const handleQtyBlur = () => {
    const parsed = parseInt(qtyInput, 10);
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
      setQtyInput(String(item.quantity));
      return;
    }
    if (parsed !== item.quantity) {
      void updateQuantity(item.cartItemId, parsed);
    }
  };

  const handleQtyKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.currentTarget.blur();
    }
  };

  const dateUpdateTimer = useRef<NodeJS.Timeout | null>(null);
  useEffect(
    () => () => {
      clearTimeout(dateUpdateTimer.current ?? undefined);
    },
    [],
  );
  const today = getTodayRentalDate();
  const minStart = addDays(today, 3);
  const isDatePassed =
    item.status === "DATE_PASSED" || item.expectedStartDate < today;
  const isLeadTimeViolation = item.expectedStartDate < minStart;
  const isDateError = isDatePassed || isLeadTimeViolation || Boolean(dateError);
  const isEnabled = item.interactionStatus
    ? item.interactionStatus === "ENABLED"
    : item.status === "AVAILABLE" && !isLeadTimeViolation && !isDatePassed;
  const isReadOnly = item.interactionStatus === "DISABLED_READ_ONLY";
  const changeDates = (nextStart: string, nextEnd: string) => {
    setStart(nextStart);
    setEnd(nextEnd);
    clearTimeout(dateUpdateTimer.current ?? undefined);
    const currentToday = getTodayRentalDate();
    let validation: string | null = null;
    if (
      !item.equipmentListingId ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1
    ) {
      validation = tProvider("validationInvalidQuantity");
    } else if (nextStart < addDays(currentToday, 3)) {
      validation = tProvider("validationLeadTime");
    } else if (nextStart > maxStartDate(currentToday)) {
      validation = tProvider("validationMaxStart");
    } else {
      const days = getRentalDayCount(nextStart, nextEnd);
      if (!days || days > 365) {
        validation = tProvider("validationInvalidDuration");
      }
    }
    if (validation) {
      setDateError(validation);
      return;
    }
    setDateError(null);
    dateUpdateTimer.current = setTimeout(() => {
      void updateDates(item.cartItemId, nextStart, nextEnd);
    }, 350);
  };
  return (
    <article className="grid min-w-0 gap-4 border-b border-border py-5 lg:grid-cols-[minmax(0,1fr)_120px_185px_180px] lg:items-center">
      <div className="flex min-w-0 items-start gap-3">
        <input
          aria-label={t("selectAria", { name: item.name })}
          checked={isEnabled && selected}
          className="mt-1 size-4 accent-primary disabled:cursor-not-allowed disabled:opacity-40"
          disabled={!isEnabled}
          onChange={onSelect}
          type="checkbox"
        />
        <Link
          className="relative size-20 shrink-0 overflow-hidden rounded border border-border bg-muted sm:size-24"
          href={`/products/${item.equipmentListingId}`}
        >
          <ProductImage
            compact
            name={item.name}
            role="thumbnail"
            sizes="96px"
            src={item.thumbnailUrl}
          />
        </Link>
        <div className="min-w-0">
          <Link
            className="line-clamp-2 text-sm font-semibold hover:text-primary"
            href={`/products/${item.equipmentListingId}`}
          >
            {item.name}
          </Link>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("ratePerDay", {
              rate: formatRate(item.currentDailyRate, item.currency, intlLocale),
            })}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("durationAndDates", {
              days: getRentalDayCount(
                item.expectedStartDate,
                item.expectedEndDate,
              ),
              start: formatIsoRentalDate(
                item.expectedStartDate,
                locale,
                t("notSelected"),
              ),
              end: formatIsoRentalDate(
                item.expectedEndDate,
                locale,
                t("notSelected"),
              ),
            })}
          </p>
          {item.pendingSync && (
            <p className="mt-1 text-xs font-semibold text-error" role="status">
              {t("pendingSync")}
            </p>
          )}
          {isReadOnly ? (
            <p className="mt-1 text-xs text-error" role="status">
              {item.message || t("statusReadOnly")}
            </p>
          ) : item.status === "INSUFFICIENT_QUANTITY" ? (
            <p className="mt-1 text-xs text-error" role="status">
              {item.message || t("statusInsufficientQuantity")}
            </p>
          ) : item.status === "DATE_PASSED" ? (
            <p className="mt-1 text-xs text-error" role="status">
              {item.message || t("statusDatePassed")}
            </p>
          ) : item.status === "LISTING_DISABLED" ||
            item.status === "UNAVAILABLE" ? (
            <p className="mt-1 text-xs text-error" role="status">
              {item.message || t("statusDisabled")}
            </p>
          ) : item.status !== "AVAILABLE" ? (
            <p className="mt-1 text-xs text-error" role="status">
              {item.message || t("statusOther")}
            </p>
          ) : isLeadTimeViolation ? (
            <p className="mt-1 text-xs text-error" role="status">
              {t("statusLeadTime")}
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex items-center gap-2 lg:block">
        <span className="text-xs text-muted-foreground lg:hidden">
          {t("quantityMobileLabel")}
        </span>
        <div className="inline-flex items-center overflow-hidden rounded border border-border">
          <button
            aria-label={t("decreaseQuantityAria", { name: item.name })}
            className="grid size-11 place-items-center md:size-8 p-0 transition-colors hover:bg-muted disabled:opacity-40"
            disabled={busy || isReadOnly || item.quantity <= 1}
            onClick={() => {
              const next = Math.max(1, item.quantity - 1);
              setQtyInput(String(next));
              void updateQuantity(item.cartItemId, next);
            }}
            type="button"
          >
            <Minus className="size-3" />
          </button>
          <input
            aria-label={t("quantityInputAria", { name: item.name })}
            className="h-11 w-12 border-x md:h-8 border-border bg-background p-0 text-center text-xs font-semibold tabular-nums outline-hidden focus:ring-1 focus:ring-primary disabled:opacity-50 [appearance:textfield] [&::-webkit-inner-spin-button]:m-0 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:m-0 [&::-webkit-outer-spin-button]:appearance-none"
            disabled={busy || isReadOnly}
            inputMode="numeric"
            min={1}
            onBlur={handleQtyBlur}
            onChange={(e) => setQtyInput(e.target.value)}
            onKeyDown={handleQtyKeyDown}
            type="number"
            value={qtyInput}
          />
          <button
            aria-label={t("increaseQuantityAria", { name: item.name })}
            className="grid size-11 place-items-center md:size-8 p-0 transition-colors hover:bg-muted disabled:opacity-40"
            disabled={busy || isReadOnly}
            onClick={() => {
              const next = item.quantity + 1;
              setQtyInput(String(next));
              void updateQuantity(item.cartItemId, next);
            }}
            type="button"
          >
            <Plus className="size-3" />
          </button>
        </div>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-2 min-[360px]:grid-cols-2 lg:col-span-1 lg:grid-cols-1">
        <label className="min-w-0 text-xs text-muted-foreground">
          {t("fromDate")}
          <input
            aria-label={t("startDateAria", { name: item.name })}
            className={cn(
              "mt-1 h-11 w-full min-w-0 rounded border bg-background px-2 text-base md:h-9 md:text-sm text-foreground disabled:opacity-50",
              isDateError
                ? "border-error text-error focus:border-error focus:ring-1 focus:ring-error"
                : "border-border",
            )}
            disabled={busy || isReadOnly}
            min={minStart}
            onChange={(event) => changeDates(event.target.value, end)}
            type="date"
            value={start}
          />
        </label>
        <label className="min-w-0 text-xs text-muted-foreground">
          {t("toDate")}
          <input
            aria-label={t("endDateAria", { name: item.name })}
            className={cn(
              "mt-1 h-11 w-full min-w-0 rounded border bg-background px-2 text-base md:h-9 md:text-sm text-foreground disabled:opacity-50",
              isDateError
                ? "border-error text-error focus:border-error focus:ring-1 focus:ring-error"
                : "border-border",
            )}
            disabled={busy || isReadOnly}
            min={start || minStart}
            onChange={(event) => changeDates(start, event.target.value)}
            type="date"
            value={end}
          />
        </label>
        {dateError ? (
          <p
            className="min-[360px]:col-span-2 text-xs font-medium text-error lg:col-span-1"
            role="status"
          >
            {dateError}
          </p>
        ) : isDatePassed ? (
          <p
            className="min-[360px]:col-span-2 text-xs font-medium text-error lg:col-span-1"
            role="status"
          >
            {t("inlineDatePassed")}
          </p>
        ) : isLeadTimeViolation ? (
          <p
            className="min-[360px]:col-span-2 text-xs font-medium text-error lg:col-span-1"
            role="status"
          >
            {t("inlineLeadTime")}
          </p>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col items-end justify-between gap-2 lg:items-end lg:justify-center">
        <p className="price-highlight whitespace-nowrap font-bold">
          {formatRate(item.estimatedRentalAmount, item.currency, intlLocale)}
        </p>
        <div className="flex items-center gap-2">
          <button
            aria-label={t("removeAria", { name: item.name })}
            className="shrink-0 rounded p-1.5 text-muted-foreground hover:text-error disabled:opacity-40"
            disabled={busy}
            onClick={() => void removeItem(item.cartItemId)}
            type="button"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>
    </article>
  );
}

interface SupplierGroup {
  supplierId: string;
  supplierName: string;
  warehouseInfo: string | null;
  items: CartItem[];
  validItems: CartItem[];
  selectedValidItems: CartItem[];
  subtotal: number;
}

export function CartPage() {
  const t = useTranslations("cart.page");
  const tBreadcrumb = useTranslations("cart.breadcrumb");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const router = useRouter();
  const { items, loading, busy, hasLoadError, clear, refresh } = useCart();
  const [excluded, setExcluded] = useState<string[]>([]);

  const minStart = addDays(getTodayRentalDate(), 3);
  const validItems = useMemo(
    () =>
      items.filter((item) =>
        item.interactionStatus
          ? item.interactionStatus === "ENABLED"
          : item.status === "AVAILABLE" && item.expectedStartDate >= minStart,
      ),
    [items, minStart],
  );

  const selectedValidItems = useMemo(
    () => validItems.filter((item) => !excluded.includes(item.cartItemId)),
    [validItems, excluded],
  );

  const supplierGroups = useMemo(() => {
    const map = new Map<string, SupplierGroup>();
    const extractWarehouseInfo = (item: CartItem) => {
      const address = item.warehouseAddress?.trim();
      if (address) return address;
      const area = [
        item.warehouseArea?.wardName?.trim(),
        item.warehouseArea?.provinceName?.trim(),
      ]
        .filter(Boolean)
        .join(", ");
      return area || null;
    };

    for (const item of items) {
      // Group strictly by supplier ID; no "general" fallback
      const rawId = item.supplierId?.trim();
      const id = rawId || `unspecified-${item.cartItemId}`;
      let group = map.get(id);
      if (!group) {
        const supplierDisplayName =
          item.supplierName?.trim() ||
          (rawId
            ? t("supplierFallback", { id: rawId.slice(0, 8) })
            : t("supplierUnspecified"));

        group = {
          supplierId: id,
          supplierName: supplierDisplayName,
          warehouseInfo: extractWarehouseInfo(item),
          items: [],
          validItems: [],
          selectedValidItems: [],
          subtotal: 0,
        };
        map.set(id, group);
      } else if (!group.warehouseInfo) {
        const warehouseInfo = extractWarehouseInfo(item);
        if (warehouseInfo) {
          group.warehouseInfo = warehouseInfo;
        }
      }
      group.items.push(item);
    }

    for (const group of map.values()) {
      group.validItems = group.items.filter((item) =>
        item.interactionStatus
          ? item.interactionStatus === "ENABLED"
          : item.status === "AVAILABLE" && item.expectedStartDate >= minStart,
      );
      group.selectedValidItems = group.validItems.filter(
        (item) => !excluded.includes(item.cartItemId),
      );
      group.subtotal = group.selectedValidItems.reduce(
        (sum, item) => sum + (item.estimatedRentalAmount ?? 0),
        0,
      );
    }
    return Array.from(map.values());
  }, [items, minStart, excluded, t]);

  const selectedAll =
    validItems.length > 0 && selectedValidItems.length === validItems.length;
  const currency = items[0]?.currency || "VND";

  const handleCheckoutGroup = (group: SupplierGroup) => {
    if (!group.selectedValidItems.length) return;
    const cartItemIds = group.selectedValidItems
      .map((item) => item.cartItemId)
      .join(",");
    router.push(`/checkout?cartItemIds=${encodeURIComponent(cartItemIds)}`);
  };

  const toggleGroupSelection = (group: SupplierGroup) => {
    const groupValidIds = group.validItems.map((i) => i.cartItemId);
    const allGroupSelected =
      groupValidIds.length > 0 &&
      groupValidIds.every((id) => !excluded.includes(id));
    if (allGroupSelected) {
      setExcluded((prev) => Array.from(new Set([...prev, ...groupValidIds])));
    } else {
      setExcluded((prev) => prev.filter((id) => !groupValidIds.includes(id)));
    }
  };

  return (
    <div className="flex-1 bg-background py-6">
      <Container>
        <nav
          aria-label={tBreadcrumb("navLabel")}
          className="mb-7 flex gap-2 text-xs text-muted-foreground"
        >
          <HomeLink className="hover:text-primary">
            {tBreadcrumb("home")}
          </HomeLink>
          <span>/</span>
          <span aria-current="page" className="text-foreground">
            {tBreadcrumb("current")}
          </span>
        </nav>
        {loading ? (
          <p className="py-20 text-center text-muted-foreground">
            {t("loading")}
          </p>
        ) : hasLoadError && items.length === 0 ? (
          <ErrorState
            action={
              <Button onClick={() => void refresh()} type="button">
                {t("retry")}
              </Button>
            }
            className="min-h-[400px]"
            description={t("loadErrorDescription")}
            title={t("loadErrorTitle")}
          />
        ) : items.length === 0 ? (
          <div className="mx-auto flex max-w-4xl flex-col items-center gap-7 py-10 sm:flex-row sm:py-16">
            <div className="w-full sm:w-1/2">
              <EmptyCartIllustration />
            </div>
            <div className="text-center sm:text-left">
              <h1 className="text-xl font-bold">{t("emptyTitle")}</h1>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                {t("emptyDescription")}
              </p>
              <Link
                className="mt-5 inline-flex items-center gap-2 rounded bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
                href="/search"
              >
                {t("browseEquipment")} <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h1 className="flex items-center gap-2 text-xl font-bold">
                <ShoppingBasket className="size-6 text-primary" />
                {t("heading")}
              </h1>
              <div className="flex items-center gap-4">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                  <input
                    checked={selectedAll}
                    disabled={!validItems.length}
                    className="size-4 accent-primary disabled:opacity-40"
                    onChange={() =>
                      setExcluded(
                        selectedAll
                          ? validItems.map((item) => item.cartItemId)
                          : [],
                      )
                    }
                    type="checkbox"
                  />
                  {t("selectAll", { count: items.length })}
                </label>
                <button
                  className="text-xs text-muted-foreground underline hover:text-error disabled:opacity-40"
                  disabled={busy}
                  onClick={() => void clear()}
                  type="button"
                >
                  {t("clearAll")}
                </button>
              </div>
            </div>

            {supplierGroups.length > 1 && (
              <div className="mb-6 rounded-lg border border-secondary/30 bg-secondary/10 p-4 text-xs text-foreground">
                <p className="font-semibold">{t("multiSupplierTitle")}</p>
                <p className="mt-1">{t("multiSupplierBody")}</p>
              </div>
            )}

            <div className="space-y-6">
              {supplierGroups.map((group) => {
                const groupValidIds = group.validItems.map((i) => i.cartItemId);
                const isGroupSelected =
                  groupValidIds.length > 0 &&
                  groupValidIds.every((id) => !excluded.includes(id));
                const hasUnpricedInGroup = group.selectedValidItems.some(
                  (item) => item.estimatedRentalAmount == null,
                );

                return (
                  <section
                    key={group.supplierId}
                    className="overflow-hidden rounded-xl border border-border bg-card shadow-xs"
                  >
                    {/* Supplier Group Header */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-3">
                      <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2.5">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <input
                            aria-label={t("selectGroupAria", {
                              supplier: group.supplierName,
                            })}
                            checked={isGroupSelected}
                            disabled={!group.validItems.length}
                            className="size-4 accent-primary disabled:opacity-40"
                            onChange={() => toggleGroupSelection(group)}
                            type="checkbox"
                          />
                          <Store className="size-4 shrink-0 text-primary" />
                          <span className="min-w-0 flex-1 break-words text-sm font-semibold text-foreground">
                            {group.supplierName}
                          </span>
                          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                            {t("groupItemsCount", {
                              count: group.items.length,
                            })}
                          </span>
                        </div>
                        {group.warehouseInfo && (
                          <div className="flex items-center gap-1 text-xs text-muted-foreground sm:ml-2">
                            <MapPin className="size-3.5 text-muted-foreground" />
                            <span>
                              {t("warehousePrefix", {
                                warehouse: group.warehouseInfo,
                              })}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {t("selectedValidCount", {
                          selected: group.selectedValidItems.length,
                          total: group.validItems.length,
                        })}
                      </div>
                    </div>

                    {/* Table Columns Title (Desktop) */}
                    <div className="hidden border-b border-border bg-muted/20 px-4 py-2 text-xs font-medium text-muted-foreground lg:grid lg:grid-cols-[minmax(0,1fr)_120px_185px_180px] lg:gap-4">
                      <span>{t("columns.equipment")}</span>
                      <span>{t("columns.quantity")}</span>
                      <span>{t("columns.rentalPeriod")}</span>
                      <span className="text-right">
                        {t("columns.subtotal")}
                      </span>
                    </div>

                    {/* Group Items */}
                    <div className="divide-y divide-border px-4">
                      {group.items.map((item) => (
                        <CartRow
                          key={item.cartItemId}
                          item={item}
                          selected={!excluded.includes(item.cartItemId)}
                          onSelect={() =>
                            setExcluded((current) =>
                              current.includes(item.cartItemId)
                                ? current.filter(
                                    (id) => id !== item.cartItemId,
                                  )
                                : [...current, item.cartItemId],
                            )
                          }
                        />
                      ))}
                    </div>

                    {/* Group Footer */}
                    <div className="flex min-w-0 flex-col items-stretch gap-3 border-t border-border bg-muted/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="text-xs text-muted-foreground">
                        {hasUnpricedInGroup && <p>{t("unpricedNotice")}</p>}
                        <p>{t("approvalNotice")}</p>
                      </div>

                      <div className="flex min-w-0 flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
                        <div className="text-right">
                          <span className="text-xs text-muted-foreground">
                            {t("groupSubtotal")}
                          </span>
                          <span className="price-highlight ml-2 text-base font-bold">
                            {formatRate(group.subtotal, currency, intlLocale)}
                          </span>
                        </div>
                        <Button
                          disabled={
                            group.selectedValidItems.length === 0 || busy
                          }
                          onClick={() => handleCheckoutGroup(group)}
                          className="gap-2"
                        >
                          {t("checkoutGroup", {
                            count: group.selectedValidItems.length,
                          })}
                          <ArrowRight className="size-4" />
                        </Button>
                      </div>
                    </div>
                  </section>
                );
              })}
            </div>

            <div className="mt-8 flex justify-start">
              <Link
                className="inline-flex items-center gap-2 rounded border border-border px-4 py-2 text-sm font-medium hover:border-primary hover:text-primary"
                href="/search"
              >
                {t("continueBrowsing")}
              </Link>
            </div>
          </>
        )}
      </Container>
    </div>
  );
}
