import "server-only";

import { API_ENDPOINTS } from "@/config/api-endpoints";
import { pickLocaleText } from "@/i18n/pure";
import { getServerLocale } from "@/i18n/server-locale";
import { ApiError, ApiInputError } from "@/services/api-error";
import type { ApiResult } from "@/services/api-error";
import { serverApiJson, serverApiResult } from "@/services/server-api";
import type {
  CatalogBrand,
  CatalogBrandDto,
  CatalogBrandListParams,
  CatalogBrandListResponse,
  CatalogCategoryDetail,
  CatalogCategoryDetailResponse,
  CatalogCategoryListResponse,
  CatalogEquipmentTypeDetail,
  CatalogEquipmentTypeDetailDto,
  CatalogEquipmentTypeListItem,
  CatalogEquipmentTypeListParams,
  CatalogEquipmentTypeListResponse,
  CatalogPagedResult,
  CatalogPublishedSpecSchema,
  CatalogPublishedSpecSchemaResponse,
} from "@/types/catalog";
import {
  normalizeCatalogBrand,
  normalizeCatalogBrandList,
  normalizeCatalogCategoryList,
  normalizeCatalogEquipmentTypeDetail,
  normalizeCatalogEquipmentTypeList,
  normalizeCatalogPublishedSpecSchema,
} from "@/utils/catalog";

export async function getCatalogBrands(
  params: CatalogBrandListParams = {},
): Promise<ApiResult<CatalogPagedResult<CatalogBrand>>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    try {
      const response = await serverApiJson<CatalogBrandListResponse>(
        API_ENDPOINTS.backend.catalog.brands.list(params),
        pickLocaleText("Không thể tải danh sách thương hiệu.", "Unable to load brands.", locale),
      );
      return normalizeCatalogBrandList(response, params);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return { data: [], page: params.page ?? 1, pageSize: params.pageSize ?? 20, totalItems: 0, totalPages: 1 };
      }
      throw error;
    }
  });
}

export async function getCatalogCategories(): Promise<
  ApiResult<CatalogPagedResult<CatalogCategoryDetail>>
> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    try {
      const response = await serverApiJson<
        CatalogCategoryDetailResponse[] | CatalogCategoryListResponse
      >(
        API_ENDPOINTS.backend.catalog.categories.list(),
        pickLocaleText("Không thể tải danh sách danh mục.", "Unable to load categories.", locale),
      );
      return normalizeCatalogCategoryList(response);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return { data: [], page: 1, pageSize: 20, totalItems: 0, totalPages: 1 };
      }
      throw error;
    }
  });
}

export async function getCatalogEquipmentTypes(
  params: CatalogEquipmentTypeListParams = {},
): Promise<ApiResult<CatalogPagedResult<CatalogEquipmentTypeListItem>>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    try {
      const response = await serverApiJson<CatalogEquipmentTypeListResponse>(
        API_ENDPOINTS.backend.catalog.equipmentTypes.list(params),
        pickLocaleText(
          "Không thể tải danh sách loại thiết bị.",
          "Unable to load equipment types.",
          locale,
        ),
      );
      return normalizeCatalogEquipmentTypeList(response, params);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return { data: [], page: params.page ?? 1, pageSize: params.pageSize ?? 20, totalItems: 0, totalPages: 1 };
      }
      throw error;
    }
  });
}

function assertCatalogId(id: string, message: string) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    throw new ApiInputError(message);
}

export async function getCatalogBrand(
  id: string,
): Promise<ApiResult<CatalogBrand>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertCatalogId(id, pickLocaleText("ID thương hiệu không hợp lệ.", "Invalid brand ID.", locale));
    const response = await serverApiJson<CatalogBrandDto>(
      API_ENDPOINTS.backend.catalog.brands.detail(id),
      pickLocaleText("Không thể tải chi tiết thương hiệu.", "Unable to load brand details.", locale),
    );
    return normalizeCatalogBrand(response);
  });
}

export async function getCatalogEquipmentType(
  id: string,
): Promise<ApiResult<CatalogEquipmentTypeDetail>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertCatalogId(id, pickLocaleText("ID loại thiết bị không hợp lệ.", "Invalid equipment type ID.", locale));
    const response = await serverApiJson<CatalogEquipmentTypeDetailDto>(
      API_ENDPOINTS.backend.catalog.equipmentTypes.detail(id),
      pickLocaleText(
        "Không thể tải chi tiết loại thiết bị.",
        "Unable to load equipment type details.",
        locale,
      ),
    );
    return normalizeCatalogEquipmentTypeDetail(response);
  });
}

export async function getCatalogEquipmentTypeSchemaVersion(
  equipmentTypeId: string,
  version: number,
): Promise<ApiResult<CatalogPublishedSpecSchema>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertCatalogId(
      equipmentTypeId,
      pickLocaleText("ID loại thiết bị không hợp lệ.", "Invalid equipment type ID.", locale),
    );
    if (!Number.isInteger(version) || version <= 0)
      throw new ApiInputError(
        pickLocaleText("Version schema không hợp lệ.", "Invalid schema version.", locale),
      );
    const response = await serverApiJson<CatalogPublishedSpecSchemaResponse>(
      API_ENDPOINTS.backend.catalog.equipmentTypes.publishedSchemaVersion(
        equipmentTypeId,
        version,
      ),
      pickLocaleText(
        "Không thể tải schema version của loại thiết bị.",
        "Unable to load equipment type schema version.",
        locale,
      ),
    );
    return normalizeCatalogPublishedSpecSchema(response);
  });
}
