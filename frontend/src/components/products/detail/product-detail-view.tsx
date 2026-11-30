import Link from "next/link";
import { CalendarDays, MapPin, Package, Tag } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { Container } from "@/components/layout/container";
import { HomeLink } from "@/components/layout/home-link";
import { getIntlLocale } from "@/i18n/locales";
import { QueryProvider } from "@/providers/query-provider";
import type {
  PublicEquipmentListing,
  PublicEquipmentListingDetail,
} from "@/types/inventory";
import type { CatalogSpecField } from "@/types/catalog";
import {
  getProductDetailImages,
  getTodayRentalDate,
  type ProductSpecification,
} from "@/utils/product-detail";
import { ProductDetailTabs } from "./product-detail-tabs";
import { ProductGallery } from "./product-gallery";
import { ProductRentalPanel } from "./product-rental-panel";
import { ProductRelatedCarousel } from "./product-related-carousel";
import type { SupplierContactResponse } from "@/types/organization";
import { ProductOrganizationCard } from "./product-organization-card";
import { ProductHeaderRating } from "@/components/reviews/product-header-rating";
import type { InitialProductReviewsData } from "@/services/review-server-service";

function formatLocalizedSpecValue(
  value: unknown,
  intlLocale: "vi-VN" | "en-US",
  labels: { notUpdated: string; yes: string; no: string },
): string {
  if (value == null || value === "") return labels.notUpdated;
  if (typeof value === "boolean") return value ? labels.yes : labels.no;
  if (typeof value === "number")
    return new Intl.NumberFormat(intlLocale).format(value);
  if (Array.isArray(value))
    return value
      .map((item) => formatLocalizedSpecValue(item, intlLocale, labels))
      .join(", ");
  if (typeof value === "object")
    return Object.entries(value)
      .map(
        ([key, item]) =>
          `${key}: ${formatLocalizedSpecValue(item, intlLocale, labels)}`,
      )
      .join("; ");
  return String(value);
}

export async function ProductDetailView({
  isAuthenticated,
  product,
  specificationFields,
  organization,
  relatedProducts,
  initialReviewsData,
}: {
  isAuthenticated: boolean;
  product: PublicEquipmentListingDetail;
  specificationFields?: CatalogSpecField[] | null;
  organization?: SupplierContactResponse | null;
  relatedProducts?: PublicEquipmentListing[];
  initialReviewsData?: InitialProductReviewsData | null;
}) {
  const [t, locale] = await Promise.all([
    getTranslations("products"),
    getLocale(),
  ]);
  const intlLocale = getIntlLocale(locale);
  const name =
    product.name?.trim() ||
    product.model?.trim() ||
    t("common.unnamedEquipment");
  const area =
    [
      product.warehouseArea?.wardName?.trim(),
      product.warehouseArea?.provinceName?.trim(),
    ]
      .filter(Boolean)
      .join(", ") || t("common.areaNotUpdated");

  const specLabels = {
    notUpdated: t("common.notUpdated"),
    yes: t("common.yes"),
    no: t("common.no"),
  };
  const specifications: ProductSpecification[] = [
    { label: t("card.model"), value: product.model || specLabels.notUpdated },
    {
      label: t("card.manufactureYear"),
      value: product.manufactureYear
        ? String(product.manufactureYear)
        : specLabels.notUpdated,
    },
  ];
  try {
    const values: unknown =
      typeof product.specValues === "string"
        ? JSON.parse(product.specValues)
        : product.specValues;
    if (values && typeof values === "object" && !Array.isArray(values)) {
      const definitions = new Map(
        (specificationFields ?? []).map((field) => [field.key, field]),
      );
      for (const [key, value] of Object.entries(values)) {
        const definition = definitions.get(key);
        const label =
          definition?.label || key.replace(/([a-z])([A-Z])/g, "$1 $2");
        const formatted =
          definition?.options?.find((option) => option.value === String(value))
            ?.label || formatLocalizedSpecValue(value, intlLocale, specLabels);
        specifications.push({
          label,
          value:
            definition?.unit && value != null && value !== ""
              ? `${formatted} ${definition.unit}`
              : formatted,
        });
      }
    }
  } catch {
    // Keep base product specs if specValues JSON is malformed.
  }

  return (
    <div className="flex-1 bg-background py-5 sm:py-6">
      <Container>
        <nav
          aria-label={t("breadcrumb.detailNavLabel")}
          className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground"
        >
          <HomeLink className="hover:text-primary">
            {t("breadcrumb.home")}
          </HomeLink>
          <span aria-hidden="true">/</span>
          <Link className="hover:text-primary" href="/search">
            {t("breadcrumb.search")}
          </Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="text-primary">
            {name}
          </span>
        </nav>
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px] xl:gap-12">
          <div className="min-w-0">
            <ProductGallery
              images={getProductDetailImages(product)}
              name={name}
              model={product.model}
            />
            <div className="mt-7 space-y-3">
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {name}
              </h1>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
                <ProductHeaderRating
                  listingId={product.id}
                  initialSummary={initialReviewsData?.summary}
                />
                <span aria-hidden="true" className="text-muted-foreground/40">
                  •
                </span>
                {product.model ? (
                  <span className="flex items-center gap-1.5">
                    <Tag aria-hidden="true" className="size-3.5" />
                    {product.model}
                  </span>
                ) : null}
                {product.manufactureYear ? (
                  <span className="flex items-center gap-1.5">
                    <CalendarDays aria-hidden="true" className="size-3.5" />
                    {t("detail.manufactureYear", {
                      year: product.manufactureYear,
                    })}
                  </span>
                ) : null}
                <span className="flex items-center gap-1.5">
                  <Package aria-hidden="true" className="size-3.5" />
                  {t("card.unitsCount", { count: product.totalQuantity })}
                </span>
              </div>
              <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                <MapPin
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-primary"
                />
                <span>{area}</span>
              </p>
              <p className="line-clamp-2 text-sm leading-6 text-muted-foreground">
                {product.description || t("detail.fallbackDescription")}
              </p>
            </div>
          </div>
          <QueryProvider>
            <ProductRentalPanel
              isAuthenticated={isAuthenticated}
              key={product.id}
              listingId={product.id}
              name={name}
              rentalRate={product.rentalRate}
              depositAmount={product.depositAmount}
              totalQuantity={product.totalQuantity}
              today={getTodayRentalDate()}
              thumbnailUrl={product.thumbnailUrl}
            />
          </QueryProvider>
          <div className="min-w-0 space-y-6 lg:col-start-1">
            {organization ? (
              <ProductOrganizationCard
                organization={organization}
                supplierId={product.organizationId}
                initialSummary={initialReviewsData?.supplierSummary}
              />
            ) : null}
            <ProductDetailTabs
              listingId={product.id}
              isAuthenticated={isAuthenticated}
              description={product.description}
              name={name}
              thumbnailUrl={product.thumbnailUrl}
              rentalRate={product.rentalRate}
              initialReviewSummary={initialReviewsData?.summary}
              initialReviews={initialReviewsData?.reviews}
              specifications={specifications}
            />
          </div>
        </div>
        {relatedProducts?.length ? (
          <div className="mt-10  border-border pt-8 sm:mt-12">
            <ProductRelatedCarousel products={relatedProducts} />
          </div>
        ) : null}
      </Container>
    </div>
  );
}
