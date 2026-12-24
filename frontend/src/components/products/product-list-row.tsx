"use client";

import Link from "next/link";
import { MapPin } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { getIntlLocale } from "@/i18n/locales";
import type { PublicEquipmentListing } from "@/types/inventory";
import { getProductThumbnailSrc } from "@/utils/product-image";
import { ProductImage } from "./product-image";
import { ProductUnavailableOverlay } from "./product-unavailable-overlay";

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

export function ProductListRow({
  product,
  equipmentTypeName,
  brandName,
  prioritizeImage = false,
}: {
  product: PublicEquipmentListing;
  equipmentTypeName?: string;
  brandName?: string;
  prioritizeImage?: boolean;
}) {
  const t = useTranslations("products");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const unavailable = product.availableQuantity <= 0;
  const name =
    product.name?.trim() ||
    product.model?.trim() ||
    t("common.unnamedEquipment");
  const area =
    [
      product.warehouseArea?.wardName?.trim(),
      product.warehouseArea?.provinceName?.trim(),
    ]
      .filter(Boolean)
      .join(", ") || t("common.areaNotUpdated");
  const dailyRate = product.rentalRate?.dailyRate;
  const attributes = [
    product.model ? t("card.modelLabel", { model: product.model }) : null,
    product.manufactureYear
      ? t("card.yearLabel", { year: product.manufactureYear })
      : null,
    unavailable ? null : t("card.availableUnitsCount", { count: product.availableQuantity }),
  ].filter(Boolean);

  const layout = "grid grid-cols-[104px_minmax(0,1fr)] gap-3 py-4 sm:grid-cols-[184px_minmax(0,1fr)] sm:gap-5 lg:grid-cols-[210px_minmax(0,1fr)_190px]";
  const content = (
    <>
      <div className="relative aspect-[16/10] self-start overflow-hidden rounded bg-muted/30">
        <ProductImage
          name={name}
          role="medium"
          src={getProductThumbnailSrc(product)}
          sizes="(min-width: 1024px) 210px, (min-width: 640px) 184px, 104px"
          loading={prioritizeImage ? "eager" : "lazy"}
          fetchPriority={prioritizeImage ? "high" : undefined}
        />
        {unavailable ? <ProductUnavailableOverlay /> : null}
      </div>
      <div className="min-w-0">
        <h3 className="line-clamp-2 text-sm font-semibold leading-5 text-foreground group-hover:text-primary-ink sm:text-base">
          {name}
        </h3>
        {equipmentTypeName || brandName ? (
          <p className="mt-1 truncate text-xs text-muted-foreground">
            {[equipmentTypeName, brandName].filter(Boolean).join(" · ")}
          </p>
        ) : null}
        {product.description ? (
          <p className="mt-2 hidden line-clamp-2 text-sm leading-5 text-muted-foreground sm:block">
            {product.description}
          </p>
        ) : null}
        <p className="mt-2 line-clamp-2 text-xs text-muted-foreground sm:mt-3">
          {attributes.join(" · ")}
        </p>
        <p className="mt-2 flex items-start gap-1 text-xs text-muted-foreground">
          <MapPin
            aria-hidden="true"
            className="mt-0.5 size-3 shrink-0 text-primary"
          />
          <span className="line-clamp-2">{area}</span>
        </p>
        <p className="mt-3 font-bold lg:hidden">
          <span className="price-highlight">
            {dailyRate != null
              ? formatRate(dailyRate, product.rentalRate?.currency, intlLocale)
              : t("common.contactPrice")}
          </span>
          {dailyRate != null ? (
            <span className="ml-1 text-xs font-normal text-muted-foreground">
              {t("common.perDay")}
            </span>
          ) : null}
        </p>
      </div>
      <div className="hidden self-start text-right lg:block">
        <p className="text-lg font-bold">
          <span className="price-highlight">
            {dailyRate != null
              ? formatRate(dailyRate, product.rentalRate?.currency, intlLocale)
              : t("common.contactPrice")}
          </span>
        </p>
        {dailyRate != null ? (
          <p className="text-xs text-muted-foreground">
            {t("common.pricePerDay")}
          </p>
        ) : null}
      </div>
    </>
  );

  return (
    <article>
      {unavailable ? (
        <div className={layout}>{content}</div>
      ) : (
        <Link
          aria-label={name}
          className={`group ${layout} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary`}
          href={`/products/${encodeURIComponent(product.id)}`}
        >
          {content}
        </Link>
      )}
    </article>
  );
}
