"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Star } from "lucide-react";
import { useTranslations } from "next-intl";
import { getListingReviewSummaries } from "@/services/review-service";
import type { ReviewSummaryResponse } from "@/types/review";
import { cn } from "@/utils/cn";

const ProductRatings = createContext<ReadonlyMap<string, ReviewSummaryResponse>>(new Map());

export function ProductCardRatings({
  products,
  children,
}: {
  products: ReadonlyArray<{ id: string }>;
  children: ReactNode;
}) {
  const ids = products.map(({ id }) => id).join(",");
  const [summaries, setSummaries] = useState(new Map<string, ReviewSummaryResponse>());

  useEffect(() => {
    let active = true;
    void getListingReviewSummaries(ids ? ids.split(",") : []).then((result) => {
      if (active) setSummaries(result);
    });
    return () => { active = false; };
  }, [ids]);

  return <ProductRatings.Provider value={summaries}>{children}</ProductRatings.Provider>;
}

type ProductCardRatingProps = {
  listingId: string;
  className?: string;
};

export function ProductCardRating({
  listingId,
  className,
}: ProductCardRatingProps) {
  const t = useTranslations("reviews");
  const summary = useContext(ProductRatings).get(listingId.toLowerCase());

  if (!summary || summary.reviewCount === 0) {
    return (
      <div
        className={cn(
          "flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground/80 sm:text-xs",
          className,
        )}
      >
        <Star className="size-3.5 shrink-0 text-muted-foreground/40 fill-transparent" />
        <span>{t("cardRating.noReviews")}</span>
      </div>
    );
  }

  const average = summary.averageRating ?? 5.0;

  return (
    <div
      className={cn("flex items-center gap-1.5 text-xs", className)}
      title={t("cardRating.ratingTitle", { average: average.toFixed(1), count: summary.reviewCount })}
    >
      <div className="flex items-center gap-0.5 text-amber-500">
        <Star className="size-3.5 fill-amber-400 text-amber-400" />
        <span className="font-bold text-foreground">
          {average.toFixed(1)}
        </span>
      </div>
      <span className="text-muted-foreground">
        ({summary.reviewCount})
      </span>
    </div>
  );
}
