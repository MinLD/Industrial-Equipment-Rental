"use client";

import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";
import { PRODUCT_FEED_GRID_CLASS_NAME } from "@/config/product-images";

export function HomeProductsFeedSkeleton() {
  const t = useTranslations("home.products");
  return (
    <div aria-label={t("loadingEquipment")} role="status">
      <span className="sr-only">{t("loadingEquipmentEllipsis")}</span>
      <div aria-hidden="true" className={PRODUCT_FEED_GRID_CLASS_NAME}>
        {Array.from({ length: 10 }, (_, index) => (
          <div className="overflow-hidden rounded border border-border" key={index}>
            <Skeleton className="aspect-[16/10] rounded-none" />
            <div className="space-y-5 p-3.5">
              <Skeleton className="h-10 w-4/5" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="ml-auto h-6 w-2/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HomeCategoryProductsSkeleton({ name }: { name?: string }) {
  const t = useTranslations("home.products");
  return (
    <section aria-label={name ? t("loadingCategoryName", { name }) : t("loadingCategoryProducts")} className="mt-8 sm:mt-10">
      {name ? <h2 className="mb-4 border-l-3 border-primary pl-2.5 text-xs font-bold uppercase sm:text-sm">{name}</h2> : <Skeleton className="mb-4 h-5 w-48" />}
      <Skeleton className="mb-4 h-8 w-64 max-w-full" />
      <HomeProductsSkeleton />
    </section>
  );
}

export function HomeProductsSkeleton() {
  const t = useTranslations("home.products");
  return (
    <div aria-label={t("loadingProducts")} role="status">
      <span className="sr-only">{t("loadingProductsEllipsis")}</span>
      <div aria-hidden="true" className="flex gap-4 overflow-hidden">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="w-4/5 shrink-0 overflow-hidden rounded border border-border sm:w-[calc((100%-2rem)/3)] lg:w-[calc((100%-3rem)/4)]" key={index}>
            <Skeleton className="aspect-[16/10] rounded-none" />
            <div className="space-y-5 p-3.5">
              <Skeleton className="h-10 w-4/5" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="ml-auto h-6 w-2/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
