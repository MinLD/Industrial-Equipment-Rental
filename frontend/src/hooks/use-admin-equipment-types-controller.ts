"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type { ApiResult } from "@/services/api-error";
import type {
  EquipmentTypePendingAction,
  EquipmentTypeRefreshHandler,
} from "@/components/admin/catalog/equipment-types/equipment-type-management-types";
import type {
  CatalogEquipmentTypeDetail,
  CatalogEquipmentTypeListItem,
  CreateCatalogEquipmentTypeRequest,
  UpdateCatalogEquipmentTypeRequest,
} from "@/types/catalog";

type UseAdminEquipmentTypesControllerParams = {
  createEquipmentType: (
    request: CreateCatalogEquipmentTypeRequest,
  ) => Promise<ApiResult<CatalogEquipmentTypeDetail>>;
  fetchEquipmentTypeDetail: (
    id: string,
  ) => Promise<ApiResult<CatalogEquipmentTypeDetail>>;
  updateEquipmentType: (
    id: string,
    request: UpdateCatalogEquipmentTypeRequest,
  ) => Promise<ApiResult<CatalogEquipmentTypeDetail>>;
};

export function useAdminEquipmentTypesController({
  createEquipmentType,
  fetchEquipmentTypeDetail,
  updateEquipmentType,
}: UseAdminEquipmentTypesControllerParams) {
  const t = useTranslations("admin");
  const [selectedEquipmentType, setSelectedEquipmentType] =
    useState<CatalogEquipmentTypeListItem | null>(null);
  const [equipmentTypeDetail, setEquipmentTypeDetail] =
    useState<CatalogEquipmentTypeDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [createRefresh, setCreateRefresh] =
    useState<EquipmentTypeRefreshHandler | null>(null);
  const [detailRefresh, setDetailRefresh] =
    useState<EquipmentTypeRefreshHandler | null>(null);
  const [isCreateDrawerOpen, setIsCreateDrawerOpen] = useState(false);
  const [isCreatingEquipmentType, setIsCreatingEquipmentType] = useState(false);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [isUpdatingEquipmentType, setIsUpdatingEquipmentType] = useState(false);
  const [pendingAction, setPendingAction] =
    useState<EquipmentTypePendingAction>(null);
  const detailRequestId = useRef(0);

  function handleOpenCreateEquipmentType(refresh: EquipmentTypeRefreshHandler) {
    setCreateRefresh(() => refresh);
    setIsCreateDrawerOpen(true);
  }

  async function handleCreateEquipmentType(
    request: CreateCatalogEquipmentTypeRequest,
  ) {
    setIsCreatingEquipmentType(true);

    try {
      const result = await createEquipmentType(request);
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }
      toast.success(t("catalog.equipmentTypes.toastCreated"));
      setIsCreateDrawerOpen(false);
      createRefresh?.();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("catalog.equipmentTypes.toastCreateError"),
      );
    } finally {
      setIsCreatingEquipmentType(false);
    }
  }

  async function handleViewEquipmentType(
    equipmentType: CatalogEquipmentTypeListItem,
    refresh?: EquipmentTypeRefreshHandler,
  ) {
    const requestId = ++detailRequestId.current;

    setSelectedEquipmentType(equipmentType);
    setEquipmentTypeDetail(null);
    setDetailError(null);
    setDetailRefresh(() => refresh ?? null);
    setIsLoadingDetail(true);

    try {
      const nextEquipmentTypeDetail = await fetchEquipmentTypeDetail(
        equipmentType.id,
      );

      if (requestId === detailRequestId.current) {
        if (!nextEquipmentTypeDetail.success) {
          setDetailError(nextEquipmentTypeDetail.error.message);
          return;
        }
        setEquipmentTypeDetail(nextEquipmentTypeDetail.data);
      }
    } catch (error) {
      if (requestId === detailRequestId.current) {
        setDetailError(
          error instanceof Error
            ? error.message
            : t("catalog.equipmentTypes.toastLoadDetailError"),
        );
      }
    } finally {
      if (requestId === detailRequestId.current) {
        setIsLoadingDetail(false);
      }
    }
  }

  async function handleUpdateEquipmentType(
    id: string,
    request: UpdateCatalogEquipmentTypeRequest,
  ) {
    setIsUpdatingEquipmentType(true);

    try {
      const updatedEquipmentType = await updateEquipmentType(id, request);

      if (!updatedEquipmentType.success) {
        toast.error(updatedEquipmentType.error.message);
        return;
      }

      setEquipmentTypeDetail(updatedEquipmentType.data);
      setSelectedEquipmentType(updatedEquipmentType.data);
      toast.success(t("catalog.equipmentTypes.toastUpdated"));
      detailRefresh?.();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("catalog.equipmentTypes.toastUpdateError"),
      );
    } finally {
      setIsUpdatingEquipmentType(false);
    }
  }

  function closeEquipmentTypeDetail() {
    ++detailRequestId.current;
    setSelectedEquipmentType(null);
    setEquipmentTypeDetail(null);
    setDetailError(null);
    setIsLoadingDetail(false);
  }

  function refreshEquipmentTypeDetail() {
    if (selectedEquipmentType) {
      void handleViewEquipmentType(
        selectedEquipmentType,
        detailRefresh ?? undefined,
      );
    }
  }

  function syncEquipmentTypeStatus(updated: CatalogEquipmentTypeDetail) {
    setEquipmentTypeDetail((current) =>
      current?.id === updated.id ? { ...current, status: updated.status } : current,
    );
  }

  return {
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
    syncEquipmentTypeStatus,
  };
}
