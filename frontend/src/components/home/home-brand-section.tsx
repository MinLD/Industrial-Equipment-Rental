import { Suspense } from "react";
import { getTranslations } from "next-intl/server";

import { HOME_BRANDS_PAGE_SIZE } from "@/config/homepage";
import { QueryProvider } from "@/providers/query-provider";
import { getCatalogBrands } from "@/services/queries/catalog-queries";
import { HomeBrandCarousel } from "./home-brand-carousel";
import { HomeBrandSkeleton } from "./home-brand-skeleton";

export async function HomeBrandSection() {
  const t = await getTranslations("home.brands");

  return (
    <section aria-labelledby="home-brand-title" className="mt-8 sm:mt-10">
      <QueryProvider>
        <Suspense fallback={
          <>
            <h2 className="mb-4 border-l-3 border-primary pl-2.5 text-sm sm:text-base font-bold uppercase tracking-wide text-foreground" id="home-brand-title">
              {t("title")}
            </h2>
            <HomeBrandSkeleton />
          </>
        }>
          <HomeBrandItems />
        </Suspense>
      </QueryProvider>
    </section>
  );
}

async function HomeBrandItems() {
  const result = await getCatalogBrands({
    page: 1,
    pageSize: HOME_BRANDS_PAGE_SIZE,
    sort: "name_asc",
  });
  return <HomeBrandCarousel initialBrands={result.success ? result.data : undefined} />;
}
