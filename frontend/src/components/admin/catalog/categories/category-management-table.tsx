"use client";

import { useMemo } from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import { DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { useAdminCategoriesController } from "@/hooks/use-admin-categories-controller";
import type {
  AdminCatalogCategoryFilterParams,
  CatalogCategoryDetail,
} from "@/types/catalog";

import {
  CategoryCreateDrawer,
  CategoryDetailDrawer,
} from "./category-form-drawer";
import type { CategoryManagementTableProps } from "./category-management-types";
import { getCategoryColumns } from "./category-table-columns";

export function CategoryManagementTable({
  createCategory,
  fetchCategories,
  fetchCategoryDetail,
  updateCategory,
}: CategoryManagementTableProps) {
  const t = useTranslations("admin");
  const {
    categoryDetail,
    closeCategoryDetail,
    detailError,
    handleCreateCategory,
    handleOpenCreateCategory,
    handleUpdateCategory,
    handleViewCategory,
    isCreateDrawerOpen,
    isCreatingCategory,
    isLoadingDetail,
    isUpdatingCategory,
    refreshCategoryDetail,
    selectedCategory,
    setIsCreateDrawerOpen,
  } = useAdminCategoriesController({
    createCategory,
    fetchCategoryDetail,
    updateCategory,
  });

  const columns = useMemo(() => getCategoryColumns(t), [t]);
  const categorySortOptions = useMemo(
    () =>
      [
        { label: t("common.sortDefault"), value: "" },
        { label: t("common.sortNameAsc"), value: "name_asc" },
        { label: t("common.sortNameDesc"), value: "name_desc" },
      ] as const,
    [t],
  );

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden">
      <DataTable<CatalogCategoryDetail, AdminCatalogCategoryFilterParams>
        bodyClassName="min-h-[260px]"
        className="h-full"
        columns={columns}
        csvColumns={[
          { header: t("common.id"), value: "id" },
          { header: t("common.name"), value: "name" },
          { header: t("common.slug"), value: (category) => category.slug ?? "" },
          {
            header: t("common.status"),
            value: (category) =>
              category.isActive
                ? t("catalog.categories.csvActive")
                : t("catalog.categories.csvInactive"),
          },
          {
            header: t("common.description"),
            value: (category) => category.description ?? "",
          },
        ]}
        csvFilename="danh-sach-danh-muc.csv"
        description={t("catalog.categories.description")}
        emptyState={t("catalog.categories.emptyState")}
        fetchData={fetchCategories}
        getRowId={(category) => category.id}
        initialFilterParams={{}}
        initialPageSize={20}
        onRowDoubleClick={(category) => {
          void handleViewCategory(category);
        }}
        pageSizeOptions={[10, 20, 50, 100]}
        renderFilters={({ filters, setFilters }) => (
          <>
            <select
              aria-label={t("catalog.categories.filterStatusAria")}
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
              aria-label={t("catalog.categories.sortAria")}
              className="h-10 w-full cursor-pointer rounded border border-input bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary sm:w-44"
              onChange={(event) => {
                setFilters({
                  ...filters,
                  sort:
                    (event.target
                      .value as AdminCatalogCategoryFilterParams["sort"]) ||
                    undefined,
                });
              }}
              value={filters.sort ?? ""}
            >
              {categorySortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </>
        )}
        renderRowActions={(category, { refresh }) => (
          <div className="flex justify-end gap-1">
            <Button
              aria-label={t("catalog.categories.viewDetailAria")}
              disabled={isLoadingDetail}
              onClick={() => {
                void handleViewCategory(category, refresh);
              }}
              size="sm"
              title={t("catalog.categories.viewDetailAria")}
              type="button"
              variant="default"
            >
              {t("common.details")}
            </Button>
          </div>
        )}
        renderToolbarActions={({ refresh }) => (
          <Button
            disabled={isCreatingCategory}
            onClick={() => {
              handleOpenCreateCategory(refresh);
            }}
            type="button"
          >
            <Plus className="size-4" />
            {t("catalog.categories.addButton")}
          </Button>
        )}
        searchPlaceholder={t("catalog.categories.searchPlaceholder")}
        title={t("catalog.categories.title")}
      />

      <CategoryCreateDrawer
        isSubmitting={isCreatingCategory}
        onOpenChange={setIsCreateDrawerOpen}
        onSubmit={handleCreateCategory}
        open={isCreateDrawerOpen}
      />
      <CategoryDetailDrawer
        category={categoryDetail}
        error={detailError}
        isLoading={isLoadingDetail}
        isSubmitting={isUpdatingCategory}
        onOpenChange={(open) => !open && closeCategoryDetail()}
        onRefresh={refreshCategoryDetail}
        onSubmit={handleUpdateCategory}
        open={Boolean(selectedCategory)}
        selectedName={selectedCategory?.name}
      />
    </div>
  );
}
