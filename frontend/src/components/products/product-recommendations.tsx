import { ProductCardRatings } from "@/components/reviews/product-card-rating";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";

import { ErrorState } from "@/components/error-state";
import {
  PRODUCT_FEED_GRID_CLASS_NAME,
  PRODUCT_FEED_IMAGE_SIZES,
} from "@/config/product-images";
import { getPublicEquipmentListings } from "@/services/queries/inventory-queries";
import { ProductGridSkeleton } from "./product-browse-skeleton";
import { ProductCard } from "./product-card";
import { ProductRefreshButton } from "./product-refresh-button";

export async function ProductRecommendations() {
  const t = await getTranslations("products.recommendations");
  return (
    <section
      aria-labelledby="product-recommendations-title"
      className="space-y-4 pt-6 sm:pt-8"
    >
      <h2
        className="border-l-3 border-primary pl-2.5 text-sm font-bold uppercase"
        id="product-recommendations-title"
      >
        {t("title")}
      </h2>
      <Suspense fallback={<ProductGridSkeleton />}>
        <RecommendedProducts />
      </Suspense>
    </section>
  );
}

async function RecommendedProducts() {
  const t = await getTranslations("products.recommendations");
  // Keep failed search terms and filters out of the fallback recommendations.
  // The server service forwards the current session cookie when one exists.
  const result = await getPublicEquipmentListings({
    sort: "recommended",
    page: 1,
    pageSize: 10,
  });

  if (!result.success) {
    return (
      <ErrorState
        className="min-h-64"
        title={t("loadErrorTitle")}
        description={t("loadErrorDescription")}
        action={<ProductRefreshButton />}
      />
    );
  }

  if (!result.data.items.length) {
    return (
      <p
        className="py-6 text-center text-sm text-muted-foreground"
        role="status"
      >
        {t("empty")}
      </p>
    );
  }

  return (
    <ProductCardRatings products={result.data.items}>
      <ul aria-label={t("listAria")} className={PRODUCT_FEED_GRID_CLASS_NAME}>
        {result.data.items.map((product) => (
          <li key={product.id}>
            <ProductCard product={product} imageSizes={PRODUCT_FEED_IMAGE_SIZES} />
          </li>
        ))}
      </ul>
    </ProductCardRatings>
  );
}
