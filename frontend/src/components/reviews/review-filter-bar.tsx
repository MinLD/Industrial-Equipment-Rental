"use client";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReviewRatingDistribution } from "@/types/review";
import { cn } from "@/utils/cn";

export type ReviewSortOption = "newest" | "oldest" | "highest" | "lowest";

type ReviewFilterBarProps = {
  totalCount: number;
  distribution: ReviewRatingDistribution;
  selectedStar: number | null; // null = all
  onSelectStar: (star: number | null) => void;
  selectedSort: ReviewSortOption;
  onSelectSort: (sort: ReviewSortOption) => void;
};

export function ReviewFilterBar({
  totalCount,
  distribution,
  selectedStar,
  onSelectStar,
  selectedSort,
  onSelectSort,
}: ReviewFilterBarProps) {
  const t = useTranslations("reviews");
  const chips = [
    { key: "all", label: t("filterBar.all"), value: null, count: totalCount },
    { key: "5", label: t("filterBar.star", { stars: 5 }), value: 5, count: distribution["5"] || 0 },
    { key: "4", label: t("filterBar.star", { stars: 4 }), value: 4, count: distribution["4"] || 0 },
    { key: "3", label: t("filterBar.star", { stars: 3 }), value: 3, count: distribution["3"] || 0 },
    { key: "2", label: t("filterBar.star", { stars: 2 }), value: 2, count: distribution["2"] || 0 },
    { key: "1", label: t("filterBar.star", { stars: 1 }), value: 1, count: distribution["1"] || 0 },
  ];

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-4 pb-2">
      {/* Filter chips */}
      <div className="flex flex-wrap items-center gap-2">
        {chips.map((chip) => {
          const isActive = selectedStar === chip.value;
          return (
            <button
              key={chip.key}
              type="button"
              onClick={() => onSelectStar(chip.value)}
              className={cn(
                "cursor-pointer rounded-full px-4 py-1.5 text-xs font-medium transition-colors",
                isActive
                  ? "outline outline-1 -outline-offset-1 outline-primary text-hover-accent-foreground shadow-xs"
                  : "bg-muted/60 text-muted-foreground hover:bg-hover-accent hover:text-hover-accent-foreground",
              )}
            >
              {chip.label} ({chip.count})
            </button>
          );
        })}
      </div>

      {/* Sort selector */}
      <div className="relative inline-flex items-center shrink-0">
        <select
          value={selectedSort}
          onChange={(e) => onSelectSort(e.target.value as ReviewSortOption)}
          className="appearance-none cursor-pointer rounded-lg border border-border bg-background px-3.5 py-1.5 pr-8 text-xs font-medium text-foreground hover:bg-hover-accent focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs"
          aria-label={t("filterBar.sortAria")}
        >
          <option value="newest">{t("filterBar.sortNewest")}</option>
          <option value="oldest">{t("filterBar.sortOldest")}</option>
          <option value="highest">{t("filterBar.sortHighest")}</option>
          <option value="lowest">{t("filterBar.sortLowest")}</option>
        </select>
        <ChevronDown className="pointer-events-none absolute right-2.5 size-3.5 text-muted-foreground" />
      </div>
    </div>
  );
}
