"use client";

import { ProductCardRatings } from "@/components/reviews/product-card-rating";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { ProductCard } from "@/components/products/product-card";
import { Button } from "@/components/ui/button";
import { PRODUCT_FEED_GRID_CLASS_NAME, PRODUCT_FEED_IMAGE_SIZES } from "@/config/product-images";
import {
  HOME_PRODUCTS_FEED_PARAMS,
  HOME_PRODUCTS_STALE_TIME,
  type HomeProductsSort,
} from "@/config/homepage";
import { fetchPublicEquipmentListings } from "@/services/public-inventory-service";
import type { PublicEquipmentListingListResponse } from "@/types/inventory";
import { HomeProductsFeedSkeleton } from "./home-products-skeleton";

export function HomeProductsFeed({
  sort,
  userId,
  initialLoadFailed = false,
  initialPage,
}: {
  sort: HomeProductsSort;
  userId: string | null;
  initialLoadFailed?: boolean;
  initialPage?: PublicEquipmentListingListResponse;
}) {
  const t = useTranslations("home.products");
  const tCommon = useTranslations("common.actions");
  const params = { ...HOME_PRODUCTS_FEED_PARAMS, sort };
  const isRecommended = sort === "recommended";
  const query = useInfiniteQuery({
    queryKey: ["home", "products", userId, params],
    queryFn: ({ pageParam, signal }) =>
      fetchPublicEquipmentListings(
        {
          ...params,
          page: pageParam,
        },
        signal,
      ),
    initialPageParam: 1,
    initialData: initialPage
      ? { pages: [initialPage], pageParams: [1] }
      : undefined,
    enabled: !initialLoadFailed,
    getNextPageParam: (lastPage) =>
      lastPage.items.length > 0 && lastPage.page < lastPage.totalPages
        ? lastPage.page + 1
        : undefined,
    staleTime: HOME_PRODUCTS_STALE_TIME,
    refetchOnWindowFocus: false,
    retry: 1,
  });
  const { fetchNextPage, hasNextPage, isFetching, isFetchNextPageError } =
    query;
  if ((initialLoadFailed || query.isError) && !query.data) {
    return (
      <ErrorState
        className="min-h-64"
        title={isRecommended ? t("recommendedErrorTitle") : t("newestErrorTitle")}
        description={t("errorDescription")}
        action={
          <Button disabled={query.isFetching} onClick={() => void query.refetch()} size="sm">
            {query.isFetching ? tCommon("retrying") : tCommon("retry")}
          </Button>
        }
      />
    );
  }

  if (query.isPending) return <HomeProductsFeedSkeleton />;

  const products = Array.from(
    new Map(
      query.data?.pages
        .flatMap((page) => page.items)
        .map((product) => [product.id, product]),
    ).values(),
  );

  if (!products.length) {
    return (
      <EmptyState
        className="min-h-64"
        title={isRecommended ? t("recommendedEmptyTitle") : t("newestEmptyTitle")}
        description={isRecommended ? t("recommendedEmptyDescription") : t("newestEmptyDescription")}
      />
    );
  }

  return (
    <>
      <ProductCardRatings products={products}>
        <ul
          aria-label={isRecommended ? t("recommendedListAriaLabel") : t("newestListAriaLabel")}
          className={PRODUCT_FEED_GRID_CLASS_NAME}
        >
          {products.map((product) => (
            <li key={product.id}>
              <ProductCard
                product={product}
                imageSizes={PRODUCT_FEED_IMAGE_SIZES}
              />
            </li>
          ))}
        </ul>
      </ProductCardRatings>
      <div
        className={query.isFetchingNextPage
          ? "pt-3 sm:pt-4"
          : "flex min-h-24 items-center justify-center py-6"}
      >
        {query.isFetchingNextPage ? (
          <HomeProductsFeedSkeleton />
        ) : isFetchNextPageError ? (
          <div
            className="flex flex-col items-center gap-3 text-center"
            role="alert"
          >
            <p className="text-sm text-muted-foreground">
              {t("loadMoreError")}
            </p>
            <Button
              disabled={isFetching}
              onClick={() => void fetchNextPage({ cancelRefetch: false })}
              size="sm"
              variant="secondary"
            >
              {tCommon("retry")}
            </Button>
          </div>
        ) : hasNextPage ? (
          <Button
            disabled={query.isFetchingNextPage}
            onClick={() => void fetchNextPage({ cancelRefetch: false })}
            size="md"
            variant="secondary"
            className="min-w-44 rounded-full font-semibold shadow-xs hover:border-primary hover:text-primary"
          >
            {query.isFetchingNextPage ? t("loadingMore") : t("loadMore")}
          </Button>
        ) : null}
      </div>
    </>
  );
}
