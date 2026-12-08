"use client";

import { LayoutGrid, List } from "lucide-react";
import { useTranslations } from "next-intl";

import { useProductBrowseNavigation } from "@/hooks/use-product-browse-navigation";
import type { ProductBrowseFilters } from "@/types/product-browse";

export function ProductResultsToolbar({
  filters,
}: {
  filters: ProductBrowseFilters;
}) {
  const t = useTranslations("products.toolbar");
  const { isPending, navigate } = useProductBrowseNavigation();

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border">
      <span className="inline-flex h-11 items-center border-b-2 border-primary px-2 text-sm font-semibold text-foreground">
        {t("allTab")}
      </span>
      <div className="flex items-center gap-2 pb-1 sm:gap-3">
        <div
          aria-label={t("viewModeAria")}
          className="flex items-center gap-0.5 rounded border border-border p-0.5"
          role="group"
        >
          <button
            aria-label={t("gridView")}
            aria-pressed={!filters.view}
            className={`flex size-8 cursor-pointer items-center justify-center rounded transition-colors focus-visible:outline-2 focus-visible:outline-primary ${!filters.view ? "outline outline-1 -outline-offset-1 outline-primary text-hover-accent-foreground" : "text-muted-foreground hover:bg-hover-accent hover:text-hover-accent-foreground"}`}
            disabled={isPending}
            onClick={() => navigate({ view: undefined, page: filters.page })}
            title={t("gridView")}
            type="button"
          >
            <LayoutGrid aria-hidden="true" className="size-4" />
          </button>
          <button
            aria-label={t("listView")}
            aria-pressed={filters.view === "list"}
            className={`flex size-8 cursor-pointer items-center justify-center rounded transition-colors focus-visible:outline-2 focus-visible:outline-primary ${filters.view === "list" ? "outline outline-1 -outline-offset-1 outline-primary text-hover-accent-foreground" : "text-muted-foreground hover:bg-hover-accent hover:text-hover-accent-foreground"}`}
            disabled={isPending}
            onClick={() => navigate({ view: "list", page: filters.page })}
            title={t("listView")}
            type="button"
          >
            <List aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
