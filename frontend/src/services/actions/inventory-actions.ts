"use server";

import { API_ENDPOINTS } from "@/config/api-endpoints";
import { pickLocaleText } from "@/i18n/pure";
import { getServerLocale } from "@/i18n/server-locale";
import {
  createEquipmentListingRequestSchema,
  equipmentListingRentalRateSchema,
  updateEquipmentListingRequestSchema,
  createInventoryAssetRequestSchema,
  updateInventoryAssetRequestSchema,
  updateInventoryAssetBookingsRequestSchema,
  createInventoryCalendarBlockRequestSchema,
} from "@/lib/validations/inventory-product";
import { ApiError } from "@/services/api-error";
import type { ApiResult } from "@/services/api-error";
import {
  serverApiJson,
  serverApiOk,
  serverApiResult,
} from "@/services/server-api";
import {
  assertInventoryId as assertListingId,
  parseInventoryRequest as parseRequest,
} from "@/services/inventory-validation";
import {
  getOwnEquipmentListing,
  getOwnEquipmentListingCalendar,
} from "@/services/queries/inventory-queries";
import type {
  DataTableFetchParams,
  DataTableFetchResult,
} from "@/types/data-table";
import type {
  CreateEquipmentListingRequest,
  EquipmentListing,
  EquipmentListingListResponse,
  EquipmentListingFilters,
  EquipmentListingRentalRate,
  UpdateEquipmentListingRequest,
  InventoryAsset,
  InventoryAssetListResponse,
  InventoryAssetCalendar,
  CreateInventoryAssetRequest,
  UpdateInventoryAssetRequest,
  UpdateInventoryAssetBookingsRequest,
  CreateInventoryCalendarBlockRequest,
  InventoryCalendarBlock,
  EquipmentListingCalendar,
  InventoryCalendarRange,
} from "@/types/inventory";

function getPagination(params: DataTableFetchParams) {
  return {
    page: Number.isFinite(params.page)
      ? Math.max(1, Math.floor(params.page))
      : 1,
    pageSize: Number.isFinite(params.pageSize)
      ? Math.min(100, Math.max(1, Math.floor(params.pageSize)))
      : 20,
  };
}

export async function getOwnEquipmentListingAssetsAction(
  id: string,
  params: DataTableFetchParams,
): Promise<ApiResult<DataTableFetchResult<InventoryAsset>>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertListingId(id, locale);
    try {
      const result = await serverApiJson<InventoryAssetListResponse>(
        API_ENDPOINTS.backend.inventory.equipmentListings.assets(
          id,
          getPagination(params),
        ),
        pickLocaleText(
          "Không thể tải danh sách máy vật lý.",
          "Unable to load physical assets.",
          locale,
        ),
      );
      return { data: result.items ?? [], totalItems: result.totalCount ?? 0 };
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return { data: [], totalItems: 0 };
      }
      throw error;
    }
  });
}

export async function createOwnInventoryAssetAction(
  id: string,
  request: CreateInventoryAssetRequest,
): Promise<ApiResult<InventoryAsset>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertListingId(id, locale);
    return serverApiJson<InventoryAsset>(
      API_ENDPOINTS.backend.inventory.equipmentListings.assets(id),
      pickLocaleText("Không thể thêm máy vật lý.", "Unable to add physical asset.", locale),
      {
        method: "POST",
        json: parseRequest(createInventoryAssetRequestSchema, request, locale),
      },
    );
  });
}

export async function getOwnInventoryAssetAction(
  id: string,
): Promise<ApiResult<InventoryAsset>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertListingId(id, locale);
    return serverApiJson<InventoryAsset>(
      API_ENDPOINTS.backend.inventory.assets.detail(id),
      pickLocaleText(
        "Không thể tải chi tiết máy vật lý.",
        "Unable to load physical asset details.",
        locale,
      ),
    );
  });
}

export async function updateOwnInventoryAssetAction(
  id: string,
  request: UpdateInventoryAssetRequest,
): Promise<ApiResult<InventoryAsset>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertListingId(id, locale);
    return serverApiJson<InventoryAsset>(
      API_ENDPOINTS.backend.inventory.assets.detail(id),
      pickLocaleText(
        "Không thể cập nhật máy vật lý.",
        "Unable to update physical asset.",
        locale,
      ),
      {
        method: "PATCH",
        json: parseRequest(updateInventoryAssetRequestSchema, request, locale),
      },
    );
  });
}

export async function updateOwnInventoryAssetBookingsAction(
  id: string,
  request: UpdateInventoryAssetBookingsRequest,
): Promise<ApiResult<InventoryAsset>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertListingId(id, locale);
    return serverApiJson<InventoryAsset>(
      API_ENDPOINTS.backend.inventory.assets.acceptingBookings(id),
      pickLocaleText(
        "Không thể cập nhật trạng thái nhận đặt thuê.",
        "Unable to update booking acceptance status.",
        locale,
      ),
      {
        method: "PATCH",
        json: parseRequest(updateInventoryAssetBookingsRequestSchema, request, locale),
      },
    );
  });
}

export async function getOwnInventoryAssetCalendarAction(
  id: string,
): Promise<ApiResult<InventoryAssetCalendar>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertListingId(id, locale);
    return serverApiJson<InventoryAssetCalendar>(
      API_ENDPOINTS.backend.inventory.assets.calendar(id),
      pickLocaleText(
        "Không thể tải lịch của máy vật lý.",
        "Unable to load physical asset calendar.",
        locale,
      ),
    );
  });
}

export async function getOwnEquipmentListingCalendarAction(
  id: string,
  range: InventoryCalendarRange,
): Promise<ApiResult<EquipmentListingCalendar>> {
  return getOwnEquipmentListingCalendar(id, range);
}

export async function createOwnInventoryCalendarBlockAction(
  assetId: string,
  request: CreateInventoryCalendarBlockRequest,
): Promise<ApiResult<InventoryCalendarBlock>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertListingId(assetId, locale);
    return serverApiJson<InventoryCalendarBlock>(
      API_ENDPOINTS.backend.inventory.assets.calendarBlocks(assetId),
      pickLocaleText(
        "Không thể tạo khoảng chặn lịch.",
        "Unable to create calendar block.",
        locale,
      ),
      {
        method: "POST",
        json: parseRequest(createInventoryCalendarBlockRequestSchema, request, locale),
      },
    );
  });
}

export async function deleteOwnInventoryCalendarBlockAction(
  assetId: string,
  blockId: string,
  expectedVersion?: number,
): Promise<ApiResult<null>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertListingId(assetId, locale);
    assertListingId(blockId, locale);
    await serverApiOk(
      API_ENDPOINTS.backend.inventory.assets.calendarBlock(assetId, blockId, expectedVersion),
      pickLocaleText(
        "Không thể xóa khoảng chặn lịch.",
        "Unable to delete calendar block.",
        locale,
      ),
      { method: "DELETE" },
    );
    return null;
  });
}

export async function getOwnEquipmentListingAction(
  id: string,
): Promise<ApiResult<EquipmentListing>> {
  return getOwnEquipmentListing(id);
}

export async function updateOwnEquipmentListingAction(
  id: string,
  request: UpdateEquipmentListingRequest,
): Promise<ApiResult<EquipmentListing>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertListingId(id, locale);
    return serverApiJson<EquipmentListing>(
      API_ENDPOINTS.backend.inventory.equipmentListings.detail(id),
      pickLocaleText(
        "Không thể cập nhật thông tin sản phẩm.",
        "Unable to update product information.",
        locale,
      ),
      {
        method: "PATCH",
        json: parseRequest(updateEquipmentListingRequestSchema, request, locale),
      },
    );
  });
}

export async function updateOwnEquipmentListingRentalRateAction(
  id: string,
  request: EquipmentListingRentalRate,
): Promise<ApiResult<EquipmentListingRentalRate>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertListingId(id, locale);
    return serverApiJson<EquipmentListingRentalRate>(
      API_ENDPOINTS.backend.inventory.equipmentListings.rentalRate(id),
      pickLocaleText("Không thể cập nhật giá thuê.", "Unable to update rental rate.", locale),
      {
        method: "PUT",
        json: parseRequest(equipmentListingRentalRateSchema, request, locale),
      },
    );
  });
}

export async function createOwnEquipmentListingAction(
  request: CreateEquipmentListingRequest,
): Promise<ApiResult<EquipmentListing>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    return serverApiJson<EquipmentListing>(
      API_ENDPOINTS.backend.inventory.equipmentListings.create,
      pickLocaleText("Không thể tạo sản phẩm.", "Unable to create product.", locale),
      {
        method: "POST",
        json: parseRequest(createEquipmentListingRequestSchema, request, locale),
      },
    );
  });
}

export async function getOwnEquipmentListingsAction(
  params: DataTableFetchParams<EquipmentListingFilters>,
): Promise<ApiResult<DataTableFetchResult<EquipmentListing>>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const page = Number.isFinite(params.page)
      ? Math.max(1, Math.floor(params.page))
      : 1;
    const pageSize = Number.isFinite(params.pageSize)
      ? Math.min(100, Math.max(1, Math.floor(params.pageSize)))
      : 20;
    const filters = params.filters ?? {};
    if (filters.equipmentTypeId) assertListingId(filters.equipmentTypeId, locale);
    if (filters.brandId) assertListingId(filters.brandId, locale);
    const status =
      filters.status === undefined
        ? undefined
        : parseRequest(
            updateEquipmentListingRequestSchema.shape.status,
            filters.status,
            locale,
          );
    try {
      const response = await serverApiJson<EquipmentListingListResponse>(
        API_ENDPOINTS.backend.inventory.equipmentListings.list({
          page,
          pageSize,
          q: params.keyword,
          equipmentTypeId: filters.equipmentTypeId || undefined,
          brandId: filters.brandId || undefined,
          status,
        }),
        pickLocaleText(
          "Không thể tải danh sách sản phẩm.",
          "Unable to load product list.",
          locale,
        ),
      );

      return {
        data: response.items ?? [],
        totalItems: response.totalCount ?? 0,
      };
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return { data: [], totalItems: 0 };
      }
      throw error;
    }
  });
}
