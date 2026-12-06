"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { AvatarWithSkeleton } from "@/components/ui/avatar-with-skeleton";
import { Badge } from "@/components/ui/badge";
import { DataTableState } from "@/components/data-table";
import type { ApiResult } from "@/services/api-error";
import { EQUIPMENT_LISTING_STATUS, type EquipmentListing, type EquipmentListingCalendar } from "@/types/inventory";
import { getEquipmentListingStatusValue } from "@/utils/inventory";
import { ProductCalendarPanel } from "./product-calendar-panel";
import type { ProductPageActions } from "./product-management-types";

type ProductCalendarViewProps = {
  fetchCalendar: ProductPageActions["fetchCalendar"];
  initialProducts: EquipmentListing[];
  initialProductId: string;
  initialCalendarResult: ApiResult<EquipmentListingCalendar> | null;
  initialToday: string;
};

export function ProductCalendarView({
  fetchCalendar,
  initialProducts,
  initialProductId,
  initialCalendarResult,
  initialToday,
}: ProductCalendarViewProps) {
  const t = useTranslations("own");
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [hasChangedProduct, setHasChangedProduct] = useState(false);
  const queryProductId = searchParams.get("productId") ?? initialProductId;
  const selectedProduct = initialProducts.find((product) => product.id === queryProductId) ?? initialProducts[0] ?? null;

  const getProductName = (product: EquipmentListing) =>
    product.name?.trim() || product.model?.trim() || t("common.unnamedProduct");

  const getStatusLabel = (status: EquipmentListing["status"]) => {
    switch (getEquipmentListingStatusValue(status)) {
      case EQUIPMENT_LISTING_STATUS.Draft:
        return t("products.statuses.draft");
      case EQUIPMENT_LISTING_STATUS.Active:
        return t("products.statuses.active");
      case EQUIPMENT_LISTING_STATUS.Inactive:
        return t("products.statuses.inactive");
      default:
        return status ? String(status) : "—";
    }
  };

  const handleSelectProduct = (productId: string) => {
    if (productId === selectedProduct?.id) return;
    setHasChangedProduct(true);
    const params = new URLSearchParams(searchParams.toString());
    params.set("productId", productId);
    // The product list is already loaded; changing this filter needs no RSC navigation.
    window.history.replaceState(null, "", `${pathname}?${params.toString()}`);
  };

  if (!selectedProduct) {
    return (
      <div className="grid h-full min-h-64 place-items-center p-6">
        <DataTableState message={t("products.calendarView.emptyProducts")} />
      </div>
    );
  }

  return (
    <div className="detail-view flex h-full min-w-0 flex-col overflow-y-auto bg-background">
      <header className="shrink-0 space-y-3 border-b border-border px-4 py-5 md:px-6">
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{t("products.calendarView.breadcrumbRoot")}</span>
          <span aria-hidden="true">/</span>
          <span>{t("products.calendarView.breadcrumbCalendar")}</span>
        </div>
        <div className="flex items-center gap-3">
          <AvatarWithSkeleton
            alt={getProductName(selectedProduct)}
            className="size-11 shrink-0 rounded-lg border border-border bg-background"
            fallback={getProductName(selectedProduct).slice(0, 2).toUpperCase()}
            fallbackClassName="rounded-lg bg-muted text-sm font-semibold text-foreground"
            imageClassName="rounded-lg object-contain"
            loading="lazy"
            src={selectedProduct.thumbnailUrl}
          />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="break-words text-lg font-semibold text-foreground">{getProductName(selectedProduct)}</h1>
              <Badge className="text-sm" variant="muted">{getStatusLabel(selectedProduct.status)}</Badge>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              {selectedProduct.model && <span>{t("common.model")}: {selectedProduct.model}</span>}
              <span>{t("products.calendarView.totalMachines")} {selectedProduct.totalQuantity}</span>
            </div>
          </div>
        </div>
      </header>
      <div className="min-w-0 flex-1 p-4 md:p-6">
        <ProductCalendarPanel
          fetchCalendar={fetchCalendar}
          initialResult={!hasChangedProduct && selectedProduct.id === initialProductId ? initialCalendarResult : undefined}
          initialToday={initialToday}
          key={selectedProduct.id}
          productId={selectedProduct.id}
          productSelector={
            <select
              aria-label={t("products.calendarView.selectProductAria")}
              className="h-10 min-w-0 max-w-full rounded border border-input bg-background px-3 text-sm text-foreground outline-none focus:border-primary sm:max-w-72"
              id="calendar-product-select"
              onChange={(event) => handleSelectProduct(event.target.value)}
              value={selectedProduct.id}
            >
              {initialProducts.map((product) => (
                <option key={product.id} value={product.id}>
                  {t("products.calendarView.productOption", { name: getProductName(product), count: product.totalQuantity })}
                </option>
              ))}
            </select>
          }
          showTodaySummary
        />
      </div>
    </div>
  );
}
