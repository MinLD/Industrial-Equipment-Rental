"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Minus, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { LoginRequiredPopover } from "@/components/auth/login-required-popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useEquipmentAvailability } from "@/hooks/use-equipment-availability";
import { formatDate } from "@/i18n/format";
import { getIntlLocale } from "@/i18n/locales";
import type { EquipmentListingRentalRateResponse } from "@/types/inventory";
import { getRentalDayCount } from "@/utils/product-detail";
import {
  calculateRentalPrice,
  RENTAL_DAYS_PER_MONTH,
  RENTAL_DAYS_PER_WEEK,
} from "@/utils/rental-pricing";
import { ProductAvailabilityStatus } from "./product-availability-status";
import { ProductRentalPriceBreakdown } from "./product-rental-price-breakdown";
import { useCart } from "@/providers/cart-provider";
import { addDays, maxStartDate } from "@/utils/cart";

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

export function ProductRentalPanel({
  isAuthenticated,
  listingId,
  name,
  rentalRate,
  depositAmount,
  totalQuantity,
  today,
  thumbnailUrl,
}: {
  isAuthenticated: boolean;
  listingId: string;
  name: string;
  rentalRate: EquipmentListingRentalRateResponse | null;
  depositAmount?: number | null;
  totalQuantity: number;
  today: string;
  thumbnailUrl: string | null;
}) {
  const t = useTranslations("products.detail.rentalPanel");
  const tCommon = useTranslations("products.common");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const minStart = addDays(today, 3);
  const [from, setFrom] = useState(minStart);
  const [to, setTo] = useState(minStart);
  const [quantityInput, setQuantityInput] = useState("1");
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const cart = useCart();
  const router = useRouter();
  const quantity = Number(quantityInput);
  const maxQuantity = Number.isFinite(totalQuantity)
    ? Math.max(0, Math.floor(totalQuantity))
    : 0;
  const days = getRentalDayCount(from, to);
  const dailyRate = rentalRate?.dailyRate;
  const hasDailyRate =
    dailyRate != null && Number.isFinite(dailyRate) && dailyRate >= 0;
  let error: string | null = null;
  if (!from || !to) error = t("errors.missingDates");
  else if (from < minStart) error = t("errors.leadTime");
  else if (from > maxStartDate(today)) error = t("errors.maxStart");
  else if (!days || days > 365) error = t("errors.invalidDuration");
  else if (!maxQuantity) error = t("errors.noInventory");
  else if (
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    quantity > maxQuantity
  )
    error = t("errors.invalidQuantityRange", { max: maxQuantity });
  else if (!listingId) error = t("errors.invalidQuantity");

  const availabilityCheck = useEquipmentAvailability(
    listingId,
    error ? null : { startDate: from, endDate: to, requestedQuantity: quantity },
  );
  const estimate = !error
    ? calculateRentalPrice(days, quantity, rentalRate)
    : null;
  const price = (value: number | null | undefined) =>
    formatRate(value, rentalRate?.currency, intlLocale);
  const deposit =
    depositAmount != null &&
    Number.isFinite(depositAmount) &&
    depositAmount >= 0
      ? formatRate(depositAmount, rentalRate?.currency ?? "VND", intlLocale)
      : tCommon("contactPrice");

  function changeStart(value: string) {
    setFrom(value);
    if (value && to < value) setTo(value);
  }
  function changeQuantity(step: number) {
    const current = Number.isSafeInteger(quantity) ? quantity : 1;
    setQuantityInput(
      String(Math.min(maxQuantity, Math.max(1, current + step))),
    );
  }

  return (
    <aside
      aria-label={t("asideAria")}
      className="min-w-0 lg:sticky lg:top-[calc(var(--site-header-height,8rem)+1.5rem)] lg:col-start-2 lg:row-start-1 lg:row-span-2"
    >
      <div className="mb-6">
        <p className="text-2xl font-bold sm:text-3xl">
          <span className="price-highlight">{hasDailyRate ? price(dailyRate) : tCommon("contactPrice")}</span>
          <span className="ml-1 text-xs font-normal text-muted-foreground">
            {tCommon("perDay")}
          </span>
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("referencePrice")}
        </p>
        <dl className="mt-4 flex justify-between gap-3 text-xs">
          <dt className="text-muted-foreground">{t("deposit")}</dt>
          <dd className="font-semibold" data-testid="rental-deposit">
            {deposit}
          </dd>
        </dl>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="min-w-0 space-y-2 text-xs font-semibold uppercase text-muted-foreground">
          <span>{t("startDate")}</span>
          <Input
            className="min-w-0 px-2 text-xs md:text-sm"
            min={minStart}
            max={maxStartDate(today)}
            onChange={(event) => changeStart(event.target.value)}
            type="date"
            value={from}
          />
        </label>
        <label className="min-w-0 space-y-2 text-xs font-semibold uppercase text-muted-foreground">
          <span>{t("endDate")}</span>
          <Input
            className="min-w-0 px-2 text-xs md:text-sm"
            min={from || minStart}
            onChange={(event) => setTo(event.target.value)}
            type="date"
            value={to}
          />
        </label>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {t("leadTimeNotice")}{" "}
        <span className="font-medium text-foreground">
          {formatIsoRentalDate(minStart, locale, tCommon("notSelected"))}
        </span>
        .
      </p>
      <div className="mt-5 space-y-2">
        <label className="text-xs font-semibold" htmlFor="rental-quantity">
          {t("quantityLabel")}
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center overflow-hidden rounded border border-border">
            <Button
              aria-label={t("decreaseQuantityAria")}
              className="size-11 rounded-none md:size-8"
              disabled={quantity <= 1 || !maxQuantity}
              onClick={() => changeQuantity(-1)}
              size="icon"
              variant="ghost"
            >
              <Minus aria-hidden="true" className="size-3.5" />
            </Button>
            <input
              aria-describedby={error ? "rental-validation" : undefined}
              aria-invalid={Boolean(
                error &&
                  (quantity < 1 ||
                    quantity > maxQuantity ||
                    !Number.isSafeInteger(quantity)),
              )}
              className="h-11 w-12 border-x md:h-8 border-border p-0 text-center text-xs font-semibold tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:m-0 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:m-0 [&::-webkit-outer-spin-button]:appearance-none focus-visible:ring-2 focus-visible:ring-primary"
              id="rental-quantity"
              inputMode="numeric"
              max={maxQuantity}
              min={1}
              onChange={(event) => setQuantityInput(event.target.value)}
              type="number"
              value={quantityInput}
            />
            <Button
              aria-label={t("increaseQuantityAria")}
              className="size-11 rounded-none md:size-8"
              disabled={quantity >= maxQuantity || !maxQuantity}
              onClick={() => changeQuantity(1)}
              size="icon"
              variant="ghost"
            >
              <Plus aria-hidden="true" className="size-3.5" />
            </Button>
          </div>
          <span className="text-xs text-muted-foreground">
            {t("maxQuantityHint", { max: maxQuantity })}
          </span>
        </div>
      </div>
      {error ? (
        <p
          className="mt-3 text-xs text-error"
          id="rental-validation"
          role="alert"
        >
          {error}
        </p>
      ) : null}
      {!error ? (
        <ProductAvailabilityStatus
          availability={availabilityCheck.availability}
          isChecking={availabilityCheck.isChecking}
          isError={availabilityCheck.isError}
          onRetry={() => void availabilityCheck.refetch()}
        />
      ) : null}
      <div className="mt-6 border-t border-border pt-4">
        <h2 className="mb-3 text-xs font-semibold">{t("estimateHeading")}</h2>
        <dl className="space-y-2.5 text-xs">
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{t("rentalDays")}</dt>
            <dd>
              {days ? t("daysValue", { days }) : t("daysPlaceholder")}
            </dd>
          </div>
          <ProductRentalPriceBreakdown
            estimate={estimate}
            currency={rentalRate?.currency}
          />
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{t("unitPrice")}</dt>
            <dd>{price(estimate?.unitTotal)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{t("quantityLabel")}</dt>
            <dd>
              {Number.isSafeInteger(quantity) && quantity > 0
                ? t("unitsValue", { count: quantity })
                : t("unitsPlaceholder")}
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
            <dt className="font-semibold">{t("estimatedTotal")}</dt>
            <dd
              aria-live="polite"
              className="price-highlight text-lg font-bold"
              data-testid="rental-total"
            >
              {price(estimate?.total)}
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-xs leading-5 text-muted-foreground">
          {t("pricingNote", {
            daysPerMonth: RENTAL_DAYS_PER_MONTH,
            daysPerWeek: RENTAL_DAYS_PER_WEEK,
          })}
        </p>
        {!error && !estimate ? (
          <p className="mt-2 text-xs text-error" role="status">
            {t("noEstimateError")}
          </p>
        ) : null}
      </div>
      <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <LoginRequiredPopover
          isAuthenticated={isAuthenticated}
          message={t("loginToAddCart")}
        >
          <Button
            disabled={!estimate || !availabilityCheck.availability?.isAvailable}
            onClick={() => setIsPreviewOpen(true)}
            variant="secondary"
          >
            {t("addToCart")}
          </Button>
        </LoginRequiredPopover>
        <LoginRequiredPopover
          isAuthenticated={isAuthenticated}
          message={t("loginToRentNow")}
          returnTo={`/checkout?${new URLSearchParams({
            listingId,
            quantity: String(quantity),
            from,
            to,
          })}`}
        >
          <Button
            disabled={
              !estimate ||
              !availabilityCheck.availability?.isAvailable ||
              depositAmount == null
            }
            onClick={() => {
              const search = new URLSearchParams({
                listingId,
                quantity: String(quantity),
                from,
                to,
              });
              router.push(`/checkout?${search}`);
            }}
            type="button"
          >
            {t("rentNow")} <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        </LoginRequiredPopover>
      </div>
      <Dialog open={isPreviewOpen} onOpenChange={setIsPreviewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("previewTitle")}</DialogTitle>
            <DialogDescription>{t("previewDescription")}</DialogDescription>
          </DialogHeader>
          <p className="font-semibold">{name}</p>
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">
                {t("previewStartDate")}
              </dt>
              <dd>
                {formatIsoRentalDate(from, locale, tCommon("notSelected"))}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{t("previewEndDate")}</dt>
              <dd>
                {formatIsoRentalDate(to, locale, tCommon("notSelected"))}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{t("previewDuration")}</dt>
              <dd>{t("daysValue", { days })}</dd>
            </div>
            <ProductRentalPriceBreakdown
              estimate={estimate}
              currency={rentalRate?.currency}
            />
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{t("unitPrice")}</dt>
              <dd>{price(estimate?.unitTotal)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{t("previewQuantity")}</dt>
              <dd>{t("unitsValue", { count: quantity })}</dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-border pt-3">
              <dt className="font-semibold">{t("estimatedTotal")}</dt>
              <dd className="price-highlight font-bold">
                {price(estimate?.total)}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{t("deposit")}</dt>
              <dd className="font-semibold">{deposit}</dd>
            </div>
          </dl>
          <p className="text-xs leading-6 text-muted-foreground">
            {t("previewDisclaimer")}
          </p>
          <DialogFooter>
            <Button onClick={() => setIsPreviewOpen(false)} variant="secondary">
              {t("adjust")}
            </Button>
            <Button
              disabled={
                cart.busy ||
                Boolean(error) ||
                !availabilityCheck.availability?.isAvailable
              }
              onClick={async () => {
                const added = await cart.addItem(
                  {
                    equipmentListingId: listingId,
                    quantity,
                    expectedStartDate: from,
                    expectedEndDate: to,
                  },
                  {
                    name,
                    thumbnailUrl,
                    currency: rentalRate?.currency || "VND",
                    dailyRate: rentalRate?.dailyRate ?? null,
                    depositAmount: depositAmount ?? null,
                    availableQuantity:
                      availabilityCheck.availability?.availableQuantity,
                  },
                );
                if (added) setIsPreviewOpen(false);
              }}
            >
              {t("confirmAddToCart")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </aside>
  );
}
