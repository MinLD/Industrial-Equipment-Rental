"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LockKeyhole, Plus, UnlockKeyhole } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useAdminEquipmentTypesController } from "@/hooks/use-admin-equipment-types-controller";
import {
  CATALOG_EQUIPMENT_TYPE_STATUS,
  type AdminCatalogEquipmentTypeFilterParams,
  type CatalogCategoryDetail,
  type CatalogEquipmentTypeListItem,
} from "@/types/catalog";

import {
  EquipmentTypeCreateDrawer,
  EquipmentTypeDetailDrawer,
} from "./equipment-type-form-drawer";
import type { EquipmentTypeManagementTableProps } from "./equipment-type-management-types";
import { getEquipmentTypeColumns } from "./equipment-type-table-columns";

export function EquipmentTypeManagementTable({
  schemaActions,
  createEquipmentType,
  disableEquipmentType,
  fetchCategories,
  fetchEquipmentTypeDetail,
  fetchEquipmentTypes,
  publishEquipmentType,
  updateEquipmentType,
}: EquipmentTypeManagementTableProps) {
  const t = useTranslations("admin");
  const [categories, setCategories] = useState<CatalogCategoryDetail[]>([]);
  const [isLoadingCategories, setIsLoadingCategories] = useState(false);
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);
  const listRefreshRef = useRef<(() => void) | null>(null);
  const {
    closeEquipmentTypeDetail,
    detailError,
    equipmentTypeDetail,
    handleCreateEquipmentType,
    handleOpenCreateEquipmentType,
    handleUpdateEquipmentType,
    handleViewEquipmentType,
    isCreateDrawerOpen,
    isCreatingEquipmentType,
    isLoadingDetail,
    isUpdatingEquipmentType,
    pendingAction,
    refreshEquipmentTypeDetail,
    selectedEquipmentType,
    setIsCreateDrawerOpen,
    setPendingAction,
  } = useAdminEquipmentTypesController({
    createEquipmentType,
    fetchEquipmentTypeDetail,
    updateEquipmentType,
  });
  const isPublishAction = pendingAction?.action === "publish";

  const columns = useMemo(() => getEquipmentTypeColumns(t), [t]);
  const equipmentTypeSortOptions = useMemo(
    () =>
      [
        { label: t("common.sortDefault"), value: "" },
        { label: t("common.sortNewest"), value: "newest" },
        { label: t("common.sortNameAsc"), value: "name_asc" },
        { label: t("common.sortNameDesc"), value: "name_desc" },
      ] as const,
    [t],
  );

  useEffect(() => {
    let isMounted = true;

    async function loadCategories() {
      setIsLoadingCategories(true);

      try {
        const nextCategories = await fetchCategories();

        if (isMounted) {
          if (!nextCategories.success) {
            toast.error(nextCategories.error.message);
            return;
          }
          setCategories(nextCategories.data);
        }
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : t("catalog.equipmentTypes.loadCategoriesError"),
        );
      } finally {
        if (isMounted) {
          setIsLoadingCategories(false);
        }
      }
    }

    void loadCategories();

    return () => {
      isMounted = false;
    };
  }, [fetchCategories, t]);

  async function handleConfirmAction() {
    if (!pendingAction) {
      return;
    }

    setIsSubmittingAction(true);

    try {
      const result = pendingAction.action === "publish"
        ? await publishEquipmentType(pendingAction.equipmentType.id)
        : await disableEquipmentType(pendingAction.equipmentType.id);
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }

      toast.success(t("common.actionSuccess"));
      pendingAction.refresh();
      setPendingAction(null);
      refreshEquipmentTypeDetail();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("common.actionError"),
      );
    } finally {
      setIsSubmittingAction(false);
    }
  }

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden">
      <DataTable<
        CatalogEquipmentTypeListItem,
        AdminCatalogEquipmentTypeFilterParams
      >
        bodyClassName="min-h-[260px]"
        className="h-full"
        columns={columns}
        csvColumns={[
          { header: t("common.id"), value: "id" },
          { header: t("common.code"), value: "code" },
          { header: t("common.name"), value: "name" },
          {
            header: t("catalog.equipmentTypes.columnCategories"),
            value: (equipmentType) =>
              equipmentType.categories
                .map((category) => category.name)
                .join(", "),
          },
          {
            header: t("catalog.equipmentTypes.csvSchemaVersion"),
            value: (equipmentType) => equipmentType.currentSchemaVersion ?? "",
          },
        ]}
        csvFilename="danh-sach-loai-thiet-bi.csv"
        description={t("catalog.equipmentTypes.description")}
        emptyState={t("catalog.equipmentTypes.emptyState")}
        fetchData={fetchEquipmentTypes}
        fetchDependencies={[categories.length]}
        getRowId={(equipmentType) => equipmentType.id}
        initialFilterParams={{}}
        initialPageSize={20}
        onRowDoubleClick={(equipmentType) => {
          void handleViewEquipmentType(equipmentType);
        }}
        pageSizeOptions={[10, 20, 50, 100]}
        renderFilters={({ filters, refresh, setFilters }) => (
          <>
            <DataTableRefreshBridge
              onRefreshReady={(nextRefresh) => {
                listRefreshRef.current = nextRefresh;
              }}
              refresh={refresh}
            />
            <select
              aria-label={t("catalog.equipmentTypes.filterStatusAria")}
              className="h-10 w-full cursor-pointer rounded border border-input bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary sm:w-48"
              onChange={(event) => {
                setFilters({
                  ...filters,
                  status:
                    event.target.value === ""
                      ? undefined
                      : (Number(
                          event.target.value,
                        ) as AdminCatalogEquipmentTypeFilterParams["status"]),
                });
              }}
              value={filters.status === undefined ? "" : String(filters.status)}
            >
              <option value="">{t("common.allStatuses")}</option>
              <option value={CATALOG_EQUIPMENT_TYPE_STATUS.Draft}>
                {t("catalog.equipmentTypes.statusDraft")}
              </option>
              <option value={CATALOG_EQUIPMENT_TYPE_STATUS.Published}>
                {t("catalog.equipmentTypes.statusPublished")}
              </option>
              <option value={CATALOG_EQUIPMENT_TYPE_STATUS.Disabled}>
                {t("catalog.equipmentTypes.statusDisabled")}
              </option>
            </select>
            <select
              aria-label={t("catalog.equipmentTypes.filterCategoryAria")}
              className="h-10 w-full cursor-pointer rounded border border-input bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary sm:w-56"
              disabled={isLoadingCategories}
              onChange={(event) => {
                setFilters({
                  ...filters,
                  categoryId: event.target.value || undefined,
                });
              }}
              value={filters.categoryId ?? ""}
            >
              <option value="">{t("catalog.equipmentTypes.allCategories")}</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            <select
              aria-label={t("catalog.equipmentTypes.sortAria")}
              className="h-10 w-full cursor-pointer rounded border border-input bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary sm:w-44"
              onChange={(event) => {
                setFilters({
                  ...filters,
                  sort: event.target.value || undefined,
                });
              }}
              value={filters.sort ?? ""}
            >
              {equipmentTypeSortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </>
        )}
        renderRowActions={(equipmentType, { refresh }) => (
          <div className="flex justify-end gap-1">
            <Button
              aria-label={t("catalog.equipmentTypes.viewDetailAria")}
              disabled={isLoadingDetail}
              onClick={() => {
                void handleViewEquipmentType(equipmentType, refresh);
              }}
              size="sm"
              title={t("catalog.equipmentTypes.viewDetailAria")}
              type="button"
              variant="default"
            >
              {t("common.details")}
            </Button>
            {equipmentType.status === CATALOG_EQUIPMENT_TYPE_STATUS.Draft ||
            equipmentType.status === CATALOG_EQUIPMENT_TYPE_STATUS.Disabled ? (
              <Button
                aria-label={t("catalog.equipmentTypes.publishAria")}
                onClick={() =>
                  setPendingAction({
                    action: "publish",
                    equipmentType,
                    refresh,
                  })
                }
                size="sm"
                title={t("catalog.equipmentTypes.publishAria")}
                type="button"
                variant="default"
              >
                {t("catalog.equipmentTypes.publishButton")}
              </Button>
            ) : null}
            {equipmentType.status ===
            CATALOG_EQUIPMENT_TYPE_STATUS.Published ? (
              <Button
                aria-label={t("catalog.equipmentTypes.disableAria")}
                onClick={() =>
                  setPendingAction({
                    action: "disable",
                    equipmentType,
                    refresh,
                  })
                }
                size="sm"
                title={t("catalog.equipmentTypes.disableAria")}
                type="button"
                variant="default"
              >
                {t("catalog.equipmentTypes.disableButton")}
              </Button>
            ) : null}
          </div>
        )}
        renderToolbarActions={({ refresh }) => (
          <Button
            disabled={isCreatingEquipmentType || isLoadingCategories}
            onClick={() => {
              handleOpenCreateEquipmentType(refresh);
            }}
            type="button"
          >
            <Plus className="size-4" />
            {t("catalog.equipmentTypes.addButton")}
          </Button>
        )}
        searchPlaceholder={t("catalog.equipmentTypes.searchPlaceholder")}
        title={t("catalog.equipmentTypes.title")}
      />

      <EquipmentTypeCreateDrawer
        categories={categories}
        isSubmitting={isCreatingEquipmentType}
        onOpenChange={setIsCreateDrawerOpen}
        onSubmit={handleCreateEquipmentType}
        open={isCreateDrawerOpen}
      />
      <EquipmentTypeDetailDrawer
        schemaActions={schemaActions}
        onSchemaPublished={() => {
          listRefreshRef.current?.();
        }}
        categories={categories}
        equipmentType={equipmentTypeDetail}
        error={detailError}
        isLoading={isLoadingDetail}
        isSubmitting={isUpdatingEquipmentType}
        onOpenChange={(open) => !open && closeEquipmentTypeDetail()}
        onRefresh={refreshEquipmentTypeDetail}
        onSubmit={handleUpdateEquipmentType}
        open={Boolean(selectedEquipmentType)}
        selectedName={selectedEquipmentType?.name}
      />
      <ConfirmDialog
        confirmLabel={
          isPublishAction
            ? t("catalog.equipmentTypes.publishButton")
            : t("catalog.equipmentTypes.disableButton")
        }
        description={
          isPublishAction
            ? pendingAction?.equipmentType.name
              ? t("catalog.equipmentTypes.publishDialogDesc", {
                  name: pendingAction.equipmentType.name,
                })
              : t("catalog.equipmentTypes.publishDialogDescFallback")
            : pendingAction?.equipmentType.name
              ? t("catalog.equipmentTypes.disableDialogDesc", {
                  name: pendingAction.equipmentType.name,
                })
              : t("catalog.equipmentTypes.disableDialogDescFallback")
        }
        icon={
          isPublishAction ? (
            <UnlockKeyhole className="size-5 text-green-600" />
          ) : (
            <LockKeyhole className="size-5" />
          )
        }
        isSubmitting={isSubmittingAction}
        onConfirm={() => {
          void handleConfirmAction();
        }}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null);
        }}
        open={Boolean(pendingAction)}
        submittingLabel={t("common.processing")}
        title={
          isPublishAction
            ? t("catalog.equipmentTypes.publishDialogTitle")
            : t("catalog.equipmentTypes.disableDialogTitle")
        }
        variant={isPublishAction ? "primary" : "danger"}
      />
    </div>
  );
}

function DataTableRefreshBridge({
  onRefreshReady,
  refresh,
}: {
  onRefreshReady: (refresh: () => void) => void;
  refresh: () => void;
}) {
  useEffect(() => {
    onRefreshReady(refresh);
  }, [onRefreshReady, refresh]);

  return null;
}
