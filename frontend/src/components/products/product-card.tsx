"use client";

import Link from "next/link";
import { MapPin } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { PRODUCT_CARD_IMAGE_SIZES } from "@/config/product-images";
import { getIntlLocale } from "@/i18n/locales";
import type { PublicEquipmentListing } from "@/types/inventory";
import { getProductThumbnailSrc } from "@/utils/product-image";
import { ProductImage } from "./product-image";
import { ProductUnavailableOverlay } from "./product-unavailable-overlay";
import { ProductCardRating } from "@/components/reviews/product-card-rating";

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

export function ProductCard({
  product,
  prioritizeImage = false,
  imageSizes = PRODUCT_CARD_IMAGE_SIZES,
}: {
  product: PublicEquipmentListing;
  equipmentTypeName?: string;
  prioritizeImage?: boolean;
  imageSizes?: string;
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
  const thumbnail = getProductThumbnailSrc(product);
  return (
    <article className="h-full min-w-0">
      <Link
        aria-label={unavailable ? `${name} – ${t("card.unavailable")}` : name}
        className="group flex h-full min-w-0 flex-col overflow-hidden rounded border border-border bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        href={`/products/${encodeURIComponent(product.id)}`}
      >
        <div className="relative aspect-[16/10] overflow-hidden bg-muted/30">
          <ProductImage
            name={name}
            role="medium"
            src={thumbnail}
            sizes={imageSizes}
            loading={prioritizeImage ? "eager" : "lazy"}
            fetchPriority={prioritizeImage ? "high" : undefined}
          />
          {unavailable ? <ProductUnavailableOverlay /> : null}
        </div>
        <div className="flex min-w-0 flex-1 flex-col p-2.5 sm:p-3.5">
          <h3 className="mb-2 min-h-10 line-clamp-2 break-words text-[13px] font-bold leading-5 sm:text-sm">
            {name}
          </h3>
          <div className="mb-2">
            <ProductCardRating listingId={product.id} />
          </div>
          <p
            className="mb-1 flex min-h-8 min-w-0 items-start gap-1.5 text-xs leading-4 text-muted-foreground"
            title={area}
          >
            <MapPin
              aria-hidden="true"
              className="mt-0.5 size-3.5 shrink-0 text-primary"
            />
            <span className="line-clamp-2">{area}</span>
          </p>
          <dl className="space-y-2 py-2 text-xs sm:py-2.5">
            <div className="hidden justify-between gap-3 sm:flex">
              <dt className="text-muted-foreground">{t("card.model")}</dt>
              <dd className="max-w-[60%] truncate text-right font-medium">
                {product.model || t("common.notUpdated")}
              </dd>
            </div>
            <div className="hidden justify-between gap-3 sm:flex">
              <dt className="text-muted-foreground">
                {t("card.manufactureYear")}
              </dt>
              <dd className="shrink-0 font-medium">
                {product.manufactureYear || t("common.notUpdated")}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="sr-only text-muted-foreground sm:not-sr-only">
                {t("card.availableQuantity")}
              </dt>
              <dd className="font-medium sm:text-right">
                <span className="sm:hidden">{t("card.availableUnitsCount", { count: product.availableQuantity })}</span>
                <span className="hidden sm:inline">{t("card.unitsCount", { count: product.availableQuantity })}</span>
              </dd>
            </div>
          </dl>
          <div className="mt-auto">
            <div className="flex flex-col items-start gap-1 border-t border-border/60 pt-2 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:border-0 sm:pt-3">
              <span className="text-[11px] font-medium uppercase text-muted-foreground sm:text-xs">
                {t("card.rentalPriceLabel")}
              </span>
              <span className="min-w-0 text-sm font-bold sm:text-base">
                <span className="price-highlight">
                  {product.rentalRate?.dailyRate != null
                    ? formatRate(
                        product.rentalRate.dailyRate,
                        product.rentalRate.currency,
                        intlLocale,
                      )
                    : t("common.contactPrice")}
                </span>
                <span className="mt-0.5 block text-[11px] font-normal text-muted-foreground sm:ml-1 sm:mt-0 sm:inline sm:text-xs">
                  {t("common.perDay")}
                </span>
              </span>
            </div>
          </div>
        </div>
      </Link>
    </article>
  );
}
