"use client";

import { useState } from "react";
import { ExternalLink, Star } from "lucide-react";
import { useTranslations } from "next-intl";

import { DetailTabs } from "@/components/layout/detail-page";
import { PRODUCT_DESCRIPTION_IMAGE_SIZES } from "@/config/product-images";
import referenceNotes from "@/config/catalog-reference-notes.json";
import type { ProductSpecification } from "@/utils/product-detail";
import { ProductImage } from "../product-image";
import type { EquipmentListingRentalRateResponse } from "@/types/inventory";
import type { ReviewListPage, ReviewSummaryResponse } from "@/types/review";
import { ProductRentalRateTable } from "./product-rental-rate-table";
import { ProductReviewsTab } from "@/components/reviews/product-reviews-tab";

const references: Partial<Record<string, {
  source: string;
  reviews: { context: string; comment: string; rating: number }[];
}>> = referenceNotes;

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
  const reference = references[listingId];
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
                {reference ? (
                  <p className="text-xs leading-relaxed text-muted-foreground">{t("catalogReferenceNotice")}</p>
                ) : null}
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
              {reference ? (
                <a
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                  href={reference.source}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("manufacturerReference")}
                  <ExternalLink aria-hidden="true" className="size-3.5" />
                </a>
              ) : null}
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
            <div className="space-y-6">
              {reference?.reviews.length ? (
                <section aria-label={t("referenceReviews")} className="rounded-xl border border-border bg-hover-accent p-4 sm:p-6">
                  <h3 className="font-semibold">{t("referenceReviews")}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">{t("referenceReviewsDescription")}</p>
                  <ul className="mt-4 space-y-3">
                    {reference.reviews.map(({ context, comment, rating }) => (
                      <li key={context} className="rounded-lg border border-border bg-background p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold">{context}</p>
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                            <Star aria-hidden="true" className="size-3.5 fill-primary" />
                            {rating}/5
                          </span>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{comment}</p>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              <ProductReviewsTab
                listingId={listingId}
                listingName={name}
                isAuthenticated={isAuthenticated}
                initialSummary={initialReviewSummary}
                initialReviews={initialReviews}
              />
            </div>
          ),
        },
      ]}
    />
  );
}
