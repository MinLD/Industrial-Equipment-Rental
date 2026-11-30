"use client";

import { useMemo, useState } from "react";
import { Plus, Power, PowerOff } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";

import { DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useAdminBrandsController } from "@/hooks/use-admin-brands-controller";
import type {
  AdminCatalogBrandFilterParams,
  CatalogBrand,
} from "@/types/catalog";

import {
  BrandCreateDrawer,
  BrandDetailDrawer,
} from "./brand-form-drawer";
import type { BrandManagementTableProps } from "./brand-management-types";
import { getBrandColumns } from "./brand-table-columns";

export function BrandManagementTable({
  createBrand,
  disableBrand,
  enableBrand,
  fetchBrandDetail,
  fetchBrands,
  updateBrand,
}: BrandManagementTableProps) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const [isTogglingBrand, setIsTogglingBrand] = useState(false);
  const {
    brandDetail,
    closeBrandDetail,
    detailError,
    handleCreateBrand,
    handleOpenCreateBrand,
    handleUpdateBrand,
    handleViewBrand,
    isCreateDrawerOpen,
    isCreatingBrand,
    isLoadingDetail,
    isUpdatingBrand,
    pendingAction,
    refreshBrandDetail,
    selectedBrand,
    setIsCreateDrawerOpen,
    setPendingAction,
  } = useAdminBrandsController({
    createBrand,
    fetchBrandDetail,
    updateBrand,
  });
  const isDisableAction = pendingAction?.action === "disable";

  const columns = useMemo(() => getBrandColumns(t, locale), [t, locale]);
  const brandSortOptions = useMemo(
    () =>
      [
        { label: t("common.sortDefault"), value: "" },
        { label: t("common.sortNewest"), value: "newest" },
        { label: t("common.sortNameAsc"), value: "name_asc" },
        { label: t("common.sortNameDesc"), value: "name_desc" },
      ] as const,
    [t],
  );

  async function handleConfirmBrandStatusChange() {
    if (!pendingAction) {
      return;
    }

    setIsTogglingBrand(true);

    try {
      const result = pendingAction.action === "disable"
        ? await disableBrand(pendingAction.brand.id)
        : await enableBrand(pendingAction.brand.id);
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }

      toast.success(t("common.actionSuccess"));
      pendingAction.refresh();
      setPendingAction(null);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("common.actionError"),
      );
    } finally {
      setIsTogglingBrand(false);
    }
  }

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden">
      <DataTable<CatalogBrand, AdminCatalogBrandFilterParams>
        bodyClassName="min-h-[260px]"
        className="h-full"
        columns={columns}
        csvColumns={[
          { header: t("common.id"), value: "id" },
          { header: t("common.code"), value: "code" },
          { header: t("common.name"), value: "name" },
          { header: t("common.slug"), value: (brand) => brand.slug ?? "" },
          {
            header: t("common.status"),
            value: (brand) =>
              brand.isActive
                ? t("catalog.brands.csvActive")
                : t("catalog.brands.csvInactive"),
          },
          { header: t("common.createdAt"), value: (brand) => brand.createdAt ?? "" },
          { header: t("common.updatedAtFull"), value: (brand) => brand.updatedAt ?? "" },
        ]}
        csvFilename="danh-sach-thuong-hieu.csv"
        description={t("catalog.brands.description")}
        emptyState={t("catalog.brands.emptyState")}
        fetchData={fetchBrands}
        getRowId={(brand) => brand.id}
        initialFilterParams={{}}
        initialPageSize={20}
        onRowDoubleClick={(brand) => {
          void handleViewBrand(brand);
        }}
        pageSizeOptions={[10, 20, 50, 100]}
        renderFilters={({ filters, setFilters }) => (
          <>
            <select
              aria-label={t("catalog.brands.filterStatusAria")}
              className="h-10 w-full cursor-pointer rounded border border-input bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary sm:w-48"
              onChange={(event) => {
                setFilters({
                  ...filters,
                  isActive:
                    event.target.value === ""
                      ? undefined
                      : event.target.value === "true",
                });
              }}
              value={
                filters.isActive === undefined ? "" : String(filters.isActive)
              }
            >
              <option value="">{t("common.allStatuses")}</option>
              <option value="true">{t("common.active")}</option>
              <option value="false">{t("common.inactive")}</option>
            </select>
            <select
              aria-label={t("catalog.brands.sortAria")}
              className="h-10 w-full cursor-pointer rounded border border-input bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary sm:w-44"
              onChange={(event) => {
                setFilters({
                  ...filters,
                  sort:
                    (event.target.value as AdminCatalogBrandFilterParams["sort"]) ||
                    undefined,
                });
              }}
              value={filters.sort ?? ""}
            >
              {brandSortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </>
        )}
        renderRowActions={(brand, { refresh }) => (
          <div className="flex justify-end gap-1">
            <Button
              aria-label={t("catalog.brands.viewDetailAria")}
              disabled={isLoadingDetail}
              onClick={() => {
                void handleViewBrand(brand, refresh);
              }}
              size="sm"
              title={t("catalog.brands.viewDetailAria")}
              type="button"
              variant="default"
            >
              {t("common.details")}
            </Button>
            <Button
              aria-label={
                brand.isActive
                  ? t("catalog.brands.disableAria")
                  : t("catalog.brands.enableAria")
              }
              onClick={() =>
                setPendingAction({
                  action: brand.isActive ? "disable" : "enable",
                  brand,
                  refresh,
                })
              }
              size="sm"
              title={
                brand.isActive
                  ? t("catalog.brands.disableAria")
                  : t("catalog.brands.enableAria")
              }
              type="button"
              variant="default"
            >
              {brand.isActive
                ? t("catalog.brands.disableButton")
                : t("catalog.brands.enableButton")}
            </Button>
          </div>
        )}
        renderToolbarActions={({ refresh }) => (
          <Button
            disabled={isCreatingBrand}
            onClick={() => {
              handleOpenCreateBrand(refresh);
            }}
            type="button"
          >
            <Plus className="size-4" />
            {t("catalog.brands.addButton")}
          </Button>
        )}
        searchPlaceholder={t("catalog.brands.searchPlaceholder")}
        title={t("catalog.brands.title")}
      />

      <BrandCreateDrawer
        isSubmitting={isCreatingBrand}
        onOpenChange={setIsCreateDrawerOpen}
        onSubmit={handleCreateBrand}
        open={isCreateDrawerOpen}
      />
      <BrandDetailDrawer
        brand={brandDetail}
        error={detailError}
        isLoading={isLoadingDetail}
        isSubmitting={isUpdatingBrand}
        onOpenChange={(open) => !open && closeBrandDetail()}
        onRefresh={refreshBrandDetail}
        onSubmit={handleUpdateBrand}
        open={Boolean(selectedBrand)}
        selectedName={selectedBrand?.name}
      />

      <ConfirmDialog
        confirmLabel={
          isDisableAction
            ? t("catalog.brands.disableButton")
            : t("catalog.brands.enableButton")
        }
        description={
          isDisableAction
            ? pendingAction?.brand.name
              ? t("catalog.brands.disableDialogDesc", { name: pendingAction.brand.name })
              : t("catalog.brands.disableDialogDescFallback")
            : pendingAction?.brand.name
              ? t("catalog.brands.enableDialogDesc", { name: pendingAction.brand.name })
              : t("catalog.brands.enableDialogDescFallback")
        }
        icon={
          isDisableAction ? (
            <PowerOff className="size-5" />
          ) : (
            <Power className="size-5 text-green-600" />
          )
        }
        isSubmitting={isTogglingBrand}
        onConfirm={() => {
          void handleConfirmBrandStatusChange();
        }}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null);
        }}
        open={Boolean(pendingAction)}
        submittingLabel={t("common.processing")}
        title={
          isDisableAction
            ? t("catalog.brands.disableDialogTitle")
            : t("catalog.brands.enableDialogTitle")
        }
        variant={isDisableAction ? "danger" : "primary"}
      />
    </div>
  );
}
