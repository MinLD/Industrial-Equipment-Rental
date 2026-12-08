"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  CATEGORY_TILE_CLASS_NAME,
  CategoryTileContent,
} from "@/components/catalog/category-tile";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { useProductBrowseNavigation } from "@/hooks/use-product-browse-navigation";
import {
  ALL_PUBLIC_AREAS,
  getPublicAreaLabel,
  parsePublicArea,
  PUBLIC_FEATURED_PROVINCES,
} from "@/lib/locations/public-area";
import { usePublicArea } from "@/providers/public-area-provider";
import type { ProductBrowseData } from "@/types/product-browse";
import { hasCatalogListings } from "@/utils/catalog";
import { ProductRefreshButton } from "./product-refresh-button";
import { ProductSpecificationQuickFilters } from "./product-specification-quick-filters";

type Props = Pick<
  ProductBrowseData,
  "filters" | "categories" | "equipmentTypes" | "products" | "specificationFields"
>;

const CATEGORY_SLIDE_CLASS_NAME = "basis-24 pl-0 sm:basis-28";
const CATEGORY_ARROW_CLASS_NAME =
  "size-8 border-[#eadfd8] bg-background text-foreground shadow-md backdrop-blur-none hover:border-primary hover:bg-background hover:text-primary disabled:hidden";

export function ProductDiscoveryFilters({
  filters,
  categories,
  equipmentTypes,
  products,
  specificationFields,
}: Props) {
  const t = useTranslations("products.filters");
  const { isPending, navigate } = useProductBrowseNavigation();
  const { area, isApplyingArea, openPicker, selectArea } = usePublicArea();
  const appliedArea =
    parsePublicArea({
      provinceCode: filters.provinceCode ?? "",
      wardCode: filters.wardCode ?? "",
    }) ?? ALL_PUBLIC_AREAS;
  const selectedArea = area ?? appliedArea;
  const selectedAreaLabel = getPublicAreaLabel(selectedArea);
  const categoryItems = categories.success
    ? categories.data.data.filter(
        (category) => category.isActive && hasCatalogListings(category),
      )
    : [];
  const selectedCategory = categoryItems.find(
    (category) => category.id === filters.categoryId,
  );
  const typeItems =
    equipmentTypes.success && selectedCategory
      ? equipmentTypes.data.data.filter(
          (type) =>
            hasCatalogListings(type) &&
            type.categories.some(
              (category) => category.id === selectedCategory.id,
            ),
        )
      : [];
  const hasDetailedArea =
    Boolean(selectedArea.wardCode) ||
    Boolean(
      selectedArea.provinceCode &&
        !PUBLIC_FEATURED_PROVINCES.some(
          (province) => province.code === selectedArea.provinceCode,
        ),
    );

  function selectCategory(categoryId?: string) {
    navigate({ categoryId, equipmentTypeId: undefined, filters: undefined });
  }

  return (
    <section aria-label={t("discoveryAria")} className="bg-background">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 py-2">
        <span className="shrink-0 text-xs text-muted-foreground">
          {t("areaLabel")}
        </span>
        <div
          aria-label={t("featuredAreasAria")}
          className="flex min-w-0 gap-2 overflow-x-auto pb-1"
          role="group"
        >
          <button
            aria-pressed={!selectedArea.provinceCode}
            className={`shrink-0 cursor-pointer rounded-full border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-hover-accent hover:text-hover-accent-foreground disabled:opacity-50 ${!selectedArea.provinceCode ? "border-primary bg-hover-accent text-primary" : "border-[#eadfd8]"}`}
            disabled={isApplyingArea}
            onClick={() => selectArea(ALL_PUBLIC_AREAS)}
            type="button"
          >
            {t("nationwide")}
          </button>
          {PUBLIC_FEATURED_PROVINCES.map((province) => (
            <button
              aria-pressed={
                selectedArea.provinceCode === province.code &&
                !selectedArea.wardCode
              }
              className={`shrink-0 cursor-pointer rounded-full border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-hover-accent hover:text-hover-accent-foreground disabled:opacity-50 ${selectedArea.provinceCode === province.code && !selectedArea.wardCode ? "border-primary bg-hover-accent text-primary" : "border-[#eadfd8]"}`}
              disabled={isApplyingArea}
              key={province.code}
              onClick={() =>
                selectArea({ provinceCode: province.code, wardCode: "" })
              }
              type="button"
            >
              {province.label}
            </button>
          ))}
          <button
            aria-pressed={hasDetailedArea}
            className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-hover-accent hover:text-hover-accent-foreground ${hasDetailedArea ? "border-primary bg-hover-accent text-primary" : "border-[#eadfd8]"}`}
            onClick={openPicker}
            type="button"
          >
            <Search aria-hidden="true" className="size-3.5" />
            {hasDetailedArea ? selectedAreaLabel : t("otherArea")}
          </button>
        </div>
      </div>
      <div className="py-2">
        {filters.equipmentTypeId ? (
          <ProductSpecificationQuickFilters
            filters={filters}
            products={products}
            specificationFields={specificationFields}
          />
        ) : selectedCategory && typeItems.length > 0 ? (
          <Carousel
            aria-label={t("selectTypeInCategoryAria", {
              name: selectedCategory.name,
            })}
            className="w-full select-none"
            opts={{ align: "start", dragFree: true, slidesToScroll: "auto" }}
          >
            <CarouselContent className="ml-0 items-start">
              {typeItems.map((type) => (
                <CarouselItem className={CATEGORY_SLIDE_CLASS_NAME} key={type.id}>
                  <button
                    className={`${CATEGORY_TILE_CLASS_NAME} w-full cursor-pointer disabled:opacity-50`}
                    disabled={isPending}
                    onClick={() =>
                      navigate({ equipmentTypeId: type.id, filters: undefined })
                    }
                    type="button"
                  >
                    <CategoryTileContent
                      category={{ name: type.name, imageUrl: type.thumbnailUrl }}
                    />
                  </button>
                </CarouselItem>
              ))}
            </CarouselContent>
            <CarouselPrevious
              aria-label={t("prevTypeAria")}
              className={`${CATEGORY_ARROW_CLASS_NAME} left-0`}
            />
            <CarouselNext
              aria-label={t("nextTypeAria")}
              className={`${CATEGORY_ARROW_CLASS_NAME} right-0`}
            />
          </Carousel>
        ) : categories.success ? (
          categoryItems.length > 0 ? (
            <Carousel
              aria-label={t("selectCategoryAria")}
              className="w-full select-none"
              opts={{ align: "start", dragFree: true, slidesToScroll: "auto" }}
            >
              <CarouselContent className="ml-0 items-start">
                {categoryItems.map((category) => (
                  <CarouselItem
                    className={CATEGORY_SLIDE_CLASS_NAME}
                    key={category.id}
                  >
                    <button
                      aria-pressed={filters.categoryId === category.id}
                      className={`${CATEGORY_TILE_CLASS_NAME} w-full cursor-pointer disabled:opacity-50 ${filters.categoryId === category.id ? "bg-hover-accent text-primary" : ""}`}
                      disabled={isPending}
                      onClick={() => selectCategory(category.id)}
                      type="button"
                    >
                      <CategoryTileContent category={category} />
                    </button>
                  </CarouselItem>
                ))}
              </CarouselContent>
              <CarouselPrevious
                aria-label={t("prevCategoryAria")}
                className={`${CATEGORY_ARROW_CLASS_NAME} left-0`}
              />
              <CarouselNext
                aria-label={t("nextCategoryAria")}
                className={`${CATEGORY_ARROW_CLASS_NAME} right-0`}
              />
            </Carousel>
          ) : (
            <p className="py-3 text-sm text-muted-foreground">
              {t("emptyCategories")}
            </p>
          )
        ) : (
          <div className="flex items-center gap-3 py-3 text-sm text-error">
            <span>{t("categoryLoadError")}</span>
            <ProductRefreshButton />
          </div>
        )}

        {selectedCategory &&
        !equipmentTypes.success &&
        !filters.equipmentTypeId ? (
          <div className="mt-3 flex items-center gap-3 pt-3 text-sm text-error">
            <span>{t("equipmentTypeLoadError")}</span>
            <ProductRefreshButton />
          </div>
        ) : null}
      </div>
    </section>
  );
}
