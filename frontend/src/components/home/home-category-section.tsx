import { Suspense } from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PageRefreshButton } from "@/components/ui/page-refresh-button";

import {
  AllEquipmentTileContent,
  CATEGORY_TILE_CLASS_NAME,
  CategoryTileContent,
} from "@/components/catalog/category-tile";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { Skeleton } from "@/components/ui/skeleton";
import { catalogBrowseHref } from "@/config/catalog-navigation";
import { getCatalogCategories } from "@/services/queries/catalog-queries";
import type { CatalogCategoryDetail } from "@/types/catalog";
import { hasCatalogListings } from "@/utils/catalog";

const CATEGORY_SLIDE_CLASS_NAME = "basis-24 grow pl-0 sm:basis-28";
const CATEGORY_ARROW_CLASS_NAME =
  "size-8 border-border/60 bg-background text-foreground shadow-md backdrop-blur-none hover:border-primary hover:bg-background hover:text-primary disabled:hidden";

export async function HomeCategorySection() {
  const t = await getTranslations("home.categories");

  return (
    <section aria-labelledby="home-category-title" className="mt-8 sm:mt-10">
      <h2
        className="mb-4 border-l-3 border-primary pl-2.5 text-sm sm:text-base font-bold uppercase tracking-wide text-foreground"
        id="home-category-title"
      >
        {t("title")}
      </h2>
      <Carousel
        aria-label={t("carouselAriaLabel")}
        className="w-full select-none rounded-xl bg-background px-3 py-3 sm:px-4 sm:py-4"
        opts={{ align: "start", dragFree: true, slidesToScroll: "auto" }}
      >
        <Suspense fallback={<HomeCategorySkeleton loadingLabel={t("loading")} />}>
          <HomeCategoryItems />
        </Suspense>
        <CarouselPrevious
          aria-label={t("previous")}
          className={`${CATEGORY_ARROW_CLASS_NAME} left-1 sm:left-2`}
        />
        <CarouselNext
          aria-label={t("next")}
          className={`${CATEGORY_ARROW_CLASS_NAME} right-1 sm:right-2`}
        />
      </Carousel>
    </section>
  );
}

async function HomeCategoryItems() {
  const [result, t] = await Promise.all([
    getCatalogCategories(),
    getTranslations("home.categories"),
  ]);
  if (!result.success) {
    return (
      <ErrorState
        action={<PageRefreshButton />}
        className="min-h-28"
        description={t("errorDescription")}
        title={t("errorTitle")}
      />
    );
  }
  const categories = result.data.data.filter(
    (category) =>
      category.isActive && category.id && hasCatalogListings(category),
  );
  if (!categories.length) {
    return (
      <EmptyState className="min-h-28" title={t("emptyTitle")} />
    );
  }
  return (
    <CarouselContent className="ml-0 items-start">
      {categories.map((category) => (
        <CarouselItem
          className={CATEGORY_SLIDE_CLASS_NAME}
          key={category.id}
        >
          <HomeCategoryCard category={category} />
        </CarouselItem>
      ))}
      <CarouselItem className={CATEGORY_SLIDE_CLASS_NAME}>
        <Link className={CATEGORY_TILE_CLASS_NAME} href={catalogBrowseHref()} prefetch={false}>
          <AllEquipmentTileContent />
        </Link>
      </CarouselItem>
    </CarouselContent>
  );
}

function HomeCategoryCard({ category }: { category: CatalogCategoryDetail }) {
  return (
    <Link
      className={CATEGORY_TILE_CLASS_NAME}
      href={catalogBrowseHref({ categoryId: category.id })}
      prefetch={false}
      title={category.name}
    >
      <CategoryTileContent category={category} heading />
    </Link>
  );
}

function HomeCategorySkeleton({ loadingLabel }: { loadingLabel: string }) {
  return (
    <div
      aria-busy="true"
      aria-label={loadingLabel}
      className="flex w-full overflow-hidden"
      role="status"
    >
      {Array.from({ length: 10 }, (_, index) => (
        <div
          aria-hidden="true"
          className="flex shrink-0 grow basis-24 flex-col items-center gap-2 px-2 py-1 sm:basis-28"
          key={index}
        >
          <Skeleton className="size-12 rounded-lg" />
          <div className="flex h-8 flex-col items-center gap-1 pt-1">
            <Skeleton className="h-2.5 w-16" />
            <Skeleton className="h-2.5 w-10" />
          </div>
        </div>
      ))}
    </div>
  );
}
