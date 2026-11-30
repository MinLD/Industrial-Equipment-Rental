"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { useOwnProductsController } from "@/hooks/use-own-products-controller";
import { useCatalogSelectOptions } from "@/hooks/use-catalog-select-options";
import { getIntlLocale } from "@/i18n/locales";
import type { ApiResult } from "@/services/api-error";
import type {
  DataTableFetchParams,
  DataTableFetchResult,
} from "@/types/data-table";
import type {
  CatalogBrand,
  CatalogEquipmentTypeListItem,
} from "@/types/catalog";
import {
  EQUIPMENT_LISTING_STATUS,
  type EquipmentListing,
  type EquipmentListingFilters,
  type EquipmentListingRentalRate,
  type UpdateEquipmentListingRequest,
} from "@/types/inventory";
import { getEquipmentListingStatusValue } from "@/utils/inventory";

import { createProductColumns } from "./product-table-columns";
import {
  ProductCreateDrawer,
  CatalogOptionsState,
} from "./product-create-drawer";
import { ProductEditDrawer } from "./product-detail-drawer";
import type {
  ProductCreateActions,
  ProductDetailActions,
} from "./product-management-types";
type ProductsManagementTableProps = {
  createActions: ProductCreateActions;
  detailActions: ProductDetailActions;
  fetchProducts: (
    params: DataTableFetchParams<EquipmentListingFilters>,
  ) => Promise<ApiResult<DataTableFetchResult<EquipmentListing>>>;
  initialBrands?: CatalogBrand[];
  initialEquipmentTypes?: CatalogEquipmentTypeListItem[];
};

export function ProductsManagementTable({
  createActions,
  detailActions,
  fetchProducts,
  initialBrands,
  initialEquipmentTypes,
}: ProductsManagementTableProps) {
  const t = useTranslations("own");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const router = useRouter();
  const columns = useMemo(
    () => createProductColumns((key) => t(key as never), intlLocale),
    [t, intlLocale],
  );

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

  const formatDate = (value: string | null | undefined) => {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat(intlLocale, {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "Asia/Ho_Chi_Minh",
    }).format(date);
  };
  const {
    isCreateDrawerOpen,
    isCreatingProduct,
    setIsCreateDrawerOpen,
    handleOpenCreateProduct,
    handleCreateProduct,
  } = useOwnProductsController(createActions.create);
  const equipmentTypes = useCatalogSelectOptions(
    createActions.fetchEquipmentTypes,
    true,
    initialEquipmentTypes,
  );
  const brands = useCatalogSelectOptions(
    createActions.fetchBrands,
    true,
    initialBrands,
  );
  const [editingProduct, setEditingProduct] = useState<EquipmentListing | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const submittingRef = useRef(false);
  const tableRefreshRef = useRef<(() => void) | null>(null);

  async function save<T>(
    operation: () => Promise<ApiResult<T>>,
    apply: (result: T) => void,
    message: string,
  ) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSaving(true);
    try {
      const result = await operation();
      if (result.success) {
        apply(result.data);
        toast.success(message);
      } else toast.error(result.error.message);
      return result;
    } finally {
      submittingRef.current = false;
      setIsSaving(false);
    }
  }

  async function updateInformation(request: UpdateEquipmentListingRequest) {
    if (!editingProduct) return;
    return save(
      () => detailActions.updateInformation(editingProduct.id, request),
      (updated) => {
        setEditingProduct(updated);
        tableRefreshRef.current?.();
      },
      request.specValues
        ? t("products.table.toast.updatedSpecs")
        : t("products.table.toast.updatedInfo"),
    );
  }

  async function updateRate(request: EquipmentListingRentalRate) {
    if (!editingProduct) return;
    return save(
      () => detailActions.updateRentalRate(editingProduct.id, request),
      (rate) => {
        setEditingProduct((current) =>
          current ? { ...current, rentalRate: rate } : current,
        );
        tableRefreshRef.current?.();
      },
      t("products.table.toast.updatedRate"),
    );
  }

  async function updateRentalRateAndDeposit(
    rateRequest: EquipmentListingRentalRate,
    depositAmount: number,
  ) {
    if (!editingProduct) return;
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSaving(true);
    try {
      const ratePromise = detailActions.updateRentalRate(
        editingProduct.id,
        rateRequest,
      );
      const depositPromise = detailActions.updateInformation(
        editingProduct.id,
        { depositAmount },
      );

      const [rateResult, depositResult] = await Promise.all([
        ratePromise,
        depositPromise,
      ]);

      if (rateResult.success && depositResult.success) {
        setEditingProduct(depositResult.data);
        tableRefreshRef.current?.();
        toast.success(t("products.table.toast.updatedRateAndDeposit"));
      } else {
        if (!rateResult.success) toast.error(rateResult.error.message);
        if (!depositResult.success) toast.error(depositResult.error.message);
      }

      return { rateResult, depositResult };
    } finally {
      submittingRef.current = false;
      setIsSaving(false);
    }
  }

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden">
      <DataTable<EquipmentListing, EquipmentListingFilters>
        bodyClassName="min-h-[260px]"
        className="h-full"
        columns={columns}
        csvColumns={[
          { header: t("products.columns.product"), value: (product) => product.name ?? "" },
          { header: t("products.columns.description"), value: (product) => product.description ?? "" },
          { header: t("products.columns.model"), value: "model" },
          {
            header: t("products.columns.status"),
            value: (product) => getStatusLabel(product.status),
          },
          { header: t("products.columns.totalQuantity"), value: "totalQuantity" },
          {
            header: t("products.columns.dailyRate"),
            value: (product) => product.rentalRate?.dailyRate ?? "",
          },
          {
            header: t("products.columns.weeklyRate"),
            value: (product) => product.rentalRate?.weeklyRate ?? "",
          },
          {
            header: t("products.columns.monthlyRate"),
            value: (product) => product.rentalRate?.monthlyRate ?? "",
          },
          {
            header: t("products.columns.currency"),
            value: (product) => product.rentalRate?.currency ?? "",
          },
          {
            header: t("products.columns.createdAt"),
            value: (product) => formatDate(product.createdAt),
          },
          {
            header: t("products.columns.updatedAt"),
            value: (product) => formatDate(product.updatedAt),
          },
        ]}
        csvFilename={t("products.table.csvFilename")}
        description={t("products.table.description")}
        emptyState={t("products.table.emptyState")}
        fetchData={fetchProducts}
        getRowId={(product) => product.id}
        initialPageSize={20}
        initialFilterParams={{}}
        onRowDoubleClick={(product) => {
          router.push(`/own/products/${product.id}`);
        }}
        pageSizeOptions={[10, 20, 50, 100]}
        renderFilters={({ filters, setFilters }) => (
          <>
            <select
              aria-label={t("products.table.filterStatusAria")}
              className="h-10 w-full cursor-pointer rounded border border-input bg-background px-3 text-sm font-semibold outline-none focus:border-primary sm:w-48"
              onChange={(event) =>
                setFilters({
                  ...filters,
                  status: event.target.value
                    ? (Number(
                        event.target.value,
                      ) as EquipmentListingFilters["status"])
                    : undefined,
                })
              }
              value={filters.status ?? ""}
            >
              <option value="">{t("products.table.allStatuses")}</option>
              {Object.values(EQUIPMENT_LISTING_STATUS).map((status) => (
                <option key={status} value={status}>
                  {getStatusLabel(status)}
                </option>
              ))}
            </select>
            <div className="w-full space-y-1 sm:w-52">
              <select
                aria-label={t("products.table.filterTypeAria")}
                className="h-10 w-full cursor-pointer rounded border border-input bg-background px-3 text-sm font-semibold outline-none focus:border-primary"
                disabled={equipmentTypes.isLoading}
                onChange={(event) =>
                  setFilters({
                    ...filters,
                    equipmentTypeId: event.target.value || undefined,
                  })
                }
                value={filters.equipmentTypeId ?? ""}
              >
                <option value="">{t("products.table.allTypes")}</option>
                {equipmentTypes.items.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name}
                  </option>
                ))}
              </select>
              <CatalogOptionsState
                {...equipmentTypes}
                label={t("products.table.typeLabel")}
                showLoadingMessage={false}
                disabled={false}
              />
            </div>
            <div className="w-full space-y-1 sm:w-48">
              <select
                aria-label={t("products.table.filterBrandAria")}
                className="h-10 w-full cursor-pointer rounded border border-input bg-background px-3 text-sm font-semibold outline-none focus:border-primary"
                disabled={brands.isLoading}
                onChange={(event) =>
                  setFilters({
                    ...filters,
                    brandId: event.target.value || undefined,
                  })
                }
                value={filters.brandId ?? ""}
              >
                <option value="">{t("products.table.allBrands")}</option>
                {brands.items.map((brand) => (
                  <option key={brand.id} value={brand.id}>
                    {brand.name}
                  </option>
                ))}
              </select>
              <CatalogOptionsState
                {...brands}
                label={t("products.table.brandLabel")}
                showLoadingMessage={false}
                disabled={false}
              />
            </div>
          </>
        )}
        renderRowActions={(product) => (
          <Button
            asChild
            size="sm"
            title={t("products.table.viewDetailTitle")}
            variant="default"
          >
            <Link
              aria-label={t("products.table.viewDetailAria", { name: getProductName(product) })}
              href={`/own/products/${product.id}`}
            >
              {t("common.details")}
            </Link>
          </Button>
        )}
        renderToolbarActions={({ refresh }) => {
          tableRefreshRef.current = refresh;
          return (
            <Button
              disabled={isCreatingProduct}
              onClick={() => handleOpenCreateProduct(refresh)}
              type="button"
            >
              <Plus className="size-4" />
              {t("products.table.addProduct")}
            </Button>
          );
        }}
        searchDebounceMs={300}
        searchPlaceholder={t("products.table.searchPlaceholder")}
        title={t("products.table.title")}
      />
      {isCreateDrawerOpen ? (
        <ProductCreateDrawer
          actions={createActions}
          brands={brands}
          equipmentTypes={equipmentTypes}
          isSubmitting={isCreatingProduct}
          onOpenChange={setIsCreateDrawerOpen}
          onSubmit={handleCreateProduct}
        />
      ) : null}
      {editingProduct ? (
        <ProductEditDrawer
          actions={detailActions}
          brandName={
            brands.items.find((b) => b.id === editingProduct.brandId)?.name
          }
          error={null}
          fetchBrands={createActions.fetchBrands}
          isLoading={false}
          isSubmitting={isSaving}
          onOpenChange={(open) => {
            if (!open) setEditingProduct(null);
          }}
          onRefresh={() => {
            tableRefreshRef.current?.();
          }}
          onUpdateInformation={updateInformation}
          onUpdateRentalRate={updateRate}
          onUpdateRentalRateAndDeposit={updateRentalRateAndDeposit}
          product={editingProduct}
          selectedName={getProductName(editingProduct)}
          typeName={
            equipmentTypes.items.find(
              (t) => t.id === editingProduct.equipmentTypeId,
            )?.name
          }
        />
      ) : null}
    </div>
  );
}
