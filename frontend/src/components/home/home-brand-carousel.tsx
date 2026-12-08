"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";

import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { BrandLogo } from "@/components/catalog/brand-logo";
import { Button } from "@/components/ui/button";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselProps,
} from "@/components/ui/carousel";
import {
  CATALOG_NAVIGATION_STALE_TIME,
  catalogBrowseHref,
} from "@/config/catalog-navigation";
import { HOME_BRANDS_PAGE_SIZE } from "@/config/homepage";
import { fetchCatalogBrands } from "@/services/catalog-service";
import type { CatalogBrand, CatalogPagedResult } from "@/types/catalog";
import { hasCatalogListings } from "@/utils/catalog";
import { HomeBrandSkeleton } from "./home-brand-skeleton";

type CarouselApi = Parameters<NonNullable<CarouselProps["setApi"]>>[0];
const SLIDE_CLASS_NAME = "basis-1/2 pl-3 sm:basis-1/4 lg:basis-1/6";
const ARROW_CLASS_NAME =
  "static size-8 translate-y-0 rounded border-border bg-background text-foreground shadow-none backdrop-blur-none hover:bg-hover-accent hover:text-hover-accent-foreground";

export function HomeBrandCarousel({
  initialBrands,
}: {
  initialBrands?: CatalogPagedResult<CatalogBrand>;
}) {
  const t = useTranslations("home.brands");
  const tCommon = useTranslations("common.actions");
  const [api, setApi] = useState<CarouselApi>();
  const query = useInfiniteQuery({
    queryKey: ["home", "brands"],
    queryFn: ({ pageParam, signal }) =>
      fetchCatalogBrands(
        {
          page: pageParam,
          pageSize: HOME_BRANDS_PAGE_SIZE,
          sort: "name_asc",
        },
        signal,
      ),
    initialPageParam: 1,
    initialData: initialBrands
      ? { pages: [initialBrands], pageParams: [1] }
      : undefined,
    getNextPageParam: (lastPage) =>
      lastPage.data.length > 0 && lastPage.page < lastPage.totalPages
        ? lastPage.page + 1
        : undefined,
    staleTime: CATALOG_NAVIGATION_STALE_TIME,
    refetchOnWindowFocus: false,
    retry: 1,
  });
  const brands = Array.from(
    new Map(
      query.data?.pages
        .flatMap((page) => page.data)
        .filter(
          (brand) => brand.id && brand.isActive && hasCatalogListings(brand),
        )
        .map((brand) => [brand.id, brand]),
    ).values(),
  );
  const { fetchNextPage, hasNextPage, isFetching, isFetchNextPageError } =
    query;

  useEffect(() => {
    if (!api || !hasNextPage || isFetching || isFetchNextPageError) return;
    const loadNext = () => {
      // Continue through pages with no eligible brands as well.
      if (
        !brands.length ||
        api.slidesInView().some((index) => index >= brands.length - 1)
      ) {
        void fetchNextPage({ cancelRefetch: false });
      }
    };
    loadNext();
    api.on("slidesInView", loadNext);
    api.on("reInit", loadNext);
    return () => {
      api.off("slidesInView", loadNext);
      api.off("reInit", loadNext);
    };
  }, [
    api,
    brands.length,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchNextPageError,
  ]);

  return (
    <Carousel
      aria-label={t("carouselAriaLabel")}
      opts={{ align: "start", loop: false }}
      setApi={setApi}
    >
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2
          className="border-l-3 border-primary pl-2.5 text-sm sm:text-base font-bold uppercase tracking-wide text-foreground"
          id="home-brand-title"
        >
          {t("title")}
        </h2>
        <div className="flex shrink-0 gap-2">
          <CarouselPrevious
            aria-label={t("previous")}
            className={ARROW_CLASS_NAME}
          />
          <CarouselNext
            aria-label={t("next")}
            className={ARROW_CLASS_NAME}
          />
        </div>
      </div>
      {query.isPending ? (
        <HomeBrandSkeleton />
      ) : query.isError && !query.data ? (
        <ErrorState
          action={
            <Button
              disabled={query.isFetching}
              onClick={() => void query.refetch()}
              size="sm"
            >
              {tCommon("retry")}
            </Button>
          }
          className="min-h-28"
          description={t("errorDescription")}
          title={t("errorTitle")}
        />
      ) : !brands.length && !hasNextPage ? (
        <EmptyState
          className="min-h-28"
          title={t("emptyTitle")}
        />
      ) : (
        <CarouselContent className="-ml-3">
          {brands.map((brand) => (
            <CarouselItem className={SLIDE_CLASS_NAME} key={brand.id}>
              <HomeBrandCard brand={brand} />
            </CarouselItem>
          ))}
          {hasNextPage ? (
            <CarouselItem className={SLIDE_CLASS_NAME} key="more">
              <div
                className="flex h-28 flex-col items-center justify-center gap-2 rounded border border-border px-3 text-center"
                role={isFetchNextPageError ? "alert" : "status"}
              >
                {isFetchNextPageError ? (
                  <>
                    <span className="text-xs text-muted-foreground">
                      {t("loadMoreError")}
                    </span>
                    <Button
                      disabled={isFetching}
                      onClick={() =>
                        void fetchNextPage({ cancelRefetch: false })
                      }
                      size="sm"
                      variant="secondary"
                    >
                      {tCommon("retry")}
                    </Button>
                  </>
                ) : (
                  <>
                    <LoaderCircle
                      aria-hidden="true"
                      className="size-5 animate-spin text-primary motion-reduce:animate-none"
                    />
                    <span className="text-xs text-muted-foreground">
                      {t("loadingBrandsEllipsis")}
                    </span>
                  </>
                )}
              </div>
            </CarouselItem>
          ) : null}
        </CarouselContent>
      )}
    </Carousel>
  );
}

function HomeBrandCard({ brand }: { brand: CatalogBrand }) {
  const t = useTranslations("home.brands");
  return (
    <Link
      aria-label={t("viewBrandEquipment", { brand: brand.name })}
      className="group flex h-28 flex-col items-center justify-center gap-2 rounded border border-border bg-background p-3 text-center transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      href={catalogBrowseHref({ brandId: brand.id })}
      prefetch={false}
    >
      <BrandLogo className="h-14" name={brand.name} src={brand.logoUrl} />
    </Link>
  );
}
