import { Suspense } from "react";
import { getTranslations } from "next-intl/server";

import { HOME_PRODUCTS_FEED_PARAMS } from "@/config/homepage";
import { QueryProvider } from "@/providers/query-provider";
import { getPublicEquipmentListings } from "@/services/queries/inventory-queries";
import { getCurrentUser } from "@/services/session-service";
import { HomeProductsFeed } from "./home-products-feed";
import { HomeProductsFeedSkeleton } from "./home-products-skeleton";
import { HomeProductsTabs } from "./home-products-tabs";

export async function HomeProductsSection() {
  const [user, t] = await Promise.all([
    getCurrentUser(),
    getTranslations("home.products"),
  ]);
  const userId = user?.id ?? null;
  return (
    <section aria-label={t("sectionAriaLabel")} className="mt-4 sm:mt-6">
      <QueryProvider key={userId ?? "guest"}>
        <HomeProductsTabs userId={userId}>
          <Suspense fallback={<HomeProductsFeedSkeleton />}>
            <HomeRecommendedProducts userId={userId} />
          </Suspense>
        </HomeProductsTabs>
      </QueryProvider>
    </section>
  );
}

async function HomeRecommendedProducts({ userId }: { userId: string | null }) {
  const result = await getPublicEquipmentListings({
    ...HOME_PRODUCTS_FEED_PARAMS,
    sort: "recommended",
    page: 1,
  });
  return (
    <HomeProductsFeed
      initialLoadFailed={!result.success}
      initialPage={result.success ? result.data : undefined}
      sort="recommended"
      userId={userId}
    />
  );
}
