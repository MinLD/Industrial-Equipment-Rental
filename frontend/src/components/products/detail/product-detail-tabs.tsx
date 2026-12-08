"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { DetailTabs } from "@/components/layout/detail-page";
import { PRODUCT_DESCRIPTION_IMAGE_SIZES } from "@/config/product-images";
import type { ProductSpecification } from "@/utils/product-detail";
import { ProductImage } from "../product-image";
import type { EquipmentListingRentalRateResponse } from "@/types/inventory";
import type { ReviewListPage, ReviewSummaryResponse } from "@/types/review";
import { ProductRentalRateTable } from "./product-rental-rate-table";
import { ProductReviewsTab } from "@/components/reviews/product-reviews-tab";

export function ProductDetailTabs({
  listingId,
  description,
  name,
  thumbnailUrl,
  specifications,
  rentalRate,
  isAuthenticated = false,
  initialReviewSummary = null,
  initialReviews = null,
}: {
  listingId: string;
  description: string | null;
  name: string;
  thumbnailUrl: string | null;
  specifications: ProductSpecification[];
  rentalRate: EquipmentListingRentalRateResponse | null;
  isAuthenticated?: boolean;
  initialReviewSummary?: ReviewSummaryResponse | null;
  initialReviews?: ReviewListPage | null;
}) {
  const t = useTranslations("products.detail.tabs");
  const [tab, setTab] = useState("description");
  return (
    <DetailTabs
      value={tab}
      onValueChange={setTab}
      items={[
        {
          value: "description",
          label: t("description"),
          content: (
            <div className="grid items-start gap-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.6fr)]">
              <div className="space-y-3">
                <p className="whitespace-pre-line break-words text-sm leading-7 text-muted-foreground">
                  {description || t("descriptionEmpty")}
                </p>
              </div>
              <div className="relative aspect-[4/3] overflow-hidden rounded-lg border border-border">
                <ProductImage
                  src={thumbnailUrl}
                  name={name}
                  role="medium"
                  sizes={PRODUCT_DESCRIPTION_IMAGE_SIZES}
                />
              </div>
            </div>
          ),
        },
        {
          value: "specifications",
          label: t("specifications"),
          content: (
            <div className="space-y-3">
              <dl
                aria-label={t("specificationsAria")}
                className="grid overflow-hidden rounded border border-border md:grid-cols-2"
              >
                {specifications.map((spec, index) => (
                  <div
                    className={`flex min-w-0 justify-between gap-4 border-b border-border px-4 py-3 text-xs last:border-b-0 ${index % 2 === 0 ? "md:border-r" : ""}`}
                    key={`${spec.label}-${index}`}
                  >
                    <dt className="text-muted-foreground">{spec.label}</dt>
                    <dd className="max-w-[60%] break-words text-right font-semibold">
                      {spec.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ),
        },
        {
          value: "rental-rates",
          label: t("rentalRates"),
          content: <ProductRentalRateTable rentalRate={rentalRate} />,
        },
        {
          value: "reviews",
          label: t("reviews"),
          content: (
            <ProductReviewsTab
              listingId={listingId}
              listingName={name}
              isAuthenticated={isAuthenticated}
              initialSummary={initialReviewSummary}
              initialReviews={initialReviews}
            />
          ),
        },
      ]}
    />
  );
}
