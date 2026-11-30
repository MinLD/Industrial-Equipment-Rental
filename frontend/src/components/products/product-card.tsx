"use client";

import Link from "next/link";
import { MapPin } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { PRODUCT_CARD_IMAGE_SIZES } from "@/config/product-images";
import { getIntlLocale } from "@/i18n/locales";
import type { PublicEquipmentListing } from "@/types/inventory";
import { getProductThumbnailSrc } from "@/utils/product-image";
import { ProductImage } from "./product-image";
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
    <article className="h-full">
      <Link
        aria-label={name}
        className="group flex h-full flex-col overflow-hidden rounded border border-border bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        href={`/products/${encodeURIComponent(product.id)}`}
      >
        <div className="relative aspect-[16/10] overflow-hidden">
          <ProductImage
            name={name}
            role="medium"
            src={thumbnail}
            sizes={imageSizes}
            loading={prioritizeImage ? "eager" : "lazy"}
            fetchPriority={prioritizeImage ? "high" : undefined}
          />
        </div>
        <div className="flex flex-1 flex-col p-3.5">
          <h3 className="mb-2 min-h-10 line-clamp-2 text-sm font-bold leading-5">
            {name}
          </h3>
          <div className="mb-2">
            <ProductCardRating listingId={product.id} />
          </div>
          <p
            className="mb-1 flex items-start gap-1.5 text-xs leading-4 text-muted-foreground"
            title={area}
          >
            <MapPin
              aria-hidden="true"
              className="mt-0.5 size-3.5 shrink-0 text-primary"
            />
            <span className="line-clamp-2">{area}</span>
          </p>
          <dl className="space-y-2 py-2.5 text-xs">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{t("card.model")}</dt>
              <dd className="max-w-[60%] truncate text-right font-medium">
                {product.model || t("common.notUpdated")}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">
                {t("card.manufactureYear")}
              </dt>
              <dd className="font-medium">
                {product.manufactureYear || t("common.notUpdated")}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">
                {t("card.availableQuantity")}
              </dt>
              <dd className="font-medium">
                {t("card.unitsCount", { count: product.availableQuantity })}
              </dd>
            </div>
          </dl>
          <div className="mt-auto">
            <div className="flex flex-wrap items-end justify-between gap-1 pt-3">
              <span className="text-xs uppercase font-medium text-muted-foreground">
                {t("card.rentalPriceLabel")}
              </span>
              <span className="text-base font-bold text-primary">
                {product.rentalRate?.dailyRate != null
                  ? formatRate(
                      product.rentalRate.dailyRate,
                      product.rentalRate.currency,
                      intlLocale,
                    )
                  : t("common.contactPrice")}
                <span className="ml-1 text-xs font-normal text-muted-foreground">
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
