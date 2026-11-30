"use server";

import { ApiInputError } from "@/services/api-error";
import type { ApiResult } from "@/services/api-error";
import { API_ENDPOINTS } from "@/config/api-endpoints";
import type { AppLocale } from "@/i18n/locales";
import { pickLocaleText } from "@/i18n/pure";
import { getServerLocale } from "@/i18n/server-locale";
import { serverApiJson, serverApiResult } from "@/services/server-api";
import {
  getCatalogBrand,
  getCatalogEquipmentType,
  getCatalogEquipmentTypeSchemaVersion,
} from "@/services/queries/catalog-queries";
import type {
  AdminCatalogBrandListParams,
  AdminCatalogBrandFilterParams,
  AdminCatalogCategoryFilterParams,
  AdminCatalogEquipmentTypeFilterParams,
  AdminCatalogEquipmentTypeListParams,
  CatalogBrand,
  CatalogBrandDto,
  CatalogBrandListParams,
  CatalogBrandListResponse,
  CatalogBrandSort,
  CatalogCategoryDetail,
  CatalogCategoryDetailResponse,
  CatalogCategoryListParams,
  CatalogCategoryListResponse,
  CatalogEquipmentTypeDetail,
  CatalogEquipmentTypeDetailDto,
  CatalogEquipmentTypeListItem,
  CatalogEquipmentTypeListParams,
  CatalogEquipmentTypeListResponse,
  CatalogPagedResult,
  CatalogPublishedSpecSchema,
  CatalogPublishedSpecSchemaResponse,
  CatalogSpecDefinition,
  CatalogSpecSchema,
  CatalogSpecificationValidationResult,
  CreateCatalogBrandRequest,
  CreateCatalogCategoryRequest,
  CreateCatalogEquipmentTypeRequest,
  UpdateCatalogBrandRequest,
  UpdateCatalogCategoryRequest,
  UpdateCatalogEquipmentTypeRequest,
  ValidateCatalogSpecificationRequest,
} from "@/types/catalog";
import type {
  DataTableFetchParams,
  DataTableFetchResult,
} from "@/types/data-table";
import {
  normalizeCatalogBrand,
  normalizeCatalogBrandList as mapCatalogBrandPagedResult,
  normalizeCatalogCategoryList as mapCatalogCategoryPagedResult,
  normalizeCatalogEquipmentTypeList,
  normalizeCatalogCategoryDetail,
  normalizeCatalogEquipmentTypeDetail,
  normalizeCatalogEquipmentTypeListItem,
  normalizeCatalogPublishedSpecSchema,
  normalizeCatalogSpecSchema,
  normalizeCatalogValidationResult,
} from "@/utils/catalog";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CATALOG_BRAND_SORT_VALUES = new Set<CatalogBrandSort>([
  "name_asc",
  "name_desc",
  "newest",
]);

export async function listCatalogBrandsAction(
  params: CatalogBrandListParams = {},
): Promise<ApiResult<CatalogPagedResult<CatalogBrand>>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const normalizedParams = normalizeCatalogBrandListParams(params);
    const response = await serverApiJson<CatalogBrandListResponse>(
      API_ENDPOINTS.backend.catalog.brands.list(normalizedParams),
      pickLocaleText("Không thể tải danh sách thương hiệu.", "Unable to load brands.", locale),
    );

    return mapCatalogBrandPagedResult(response, normalizedParams);
  });
}

export async function getCatalogBrandAction(
  brandId: string,
): Promise<ApiResult<CatalogBrand>> {
  return getCatalogBrand(brandId);
}

export async function listAdminCatalogBrandsAction(
  params: AdminCatalogBrandListParams = {},
): Promise<ApiResult<CatalogPagedResult<CatalogBrand>>> {
  return serverApiResult(() => listAdminCatalogBrands(params));
}

async function listAdminCatalogBrands(
  params: AdminCatalogBrandListParams = {},
): Promise<CatalogPagedResult<CatalogBrand>> {
  const locale = await getServerLocale();
  const normalizedParams = normalizeCatalogBrandListParams(params);
  const response = await serverApiJson<CatalogBrandListResponse>(
    API_ENDPOINTS.backend.catalog.brands.adminList(normalizedParams),
    pickLocaleText("Không thể tải danh sách thương hiệu.", "Unable to load brands.", locale),
  );

  return mapCatalogBrandPagedResult(response, normalizedParams);
}

export async function getAdminCatalogBrandsAction(
  params: DataTableFetchParams<AdminCatalogBrandFilterParams>,
): Promise<ApiResult<DataTableFetchResult<CatalogBrand>>> {
  return serverApiResult(async () => {
    const response = await listAdminCatalogBrands({
      isActive: params.filters?.isActive,
      keyword: params.keyword,
      page: params.page,
      pageSize: params.pageSize,
      sort: params.filters?.sort,
    });

    return {
      data: response.data,
      totalItems: response.totalItems,
    };
  });
}

export async function getAdminCatalogBrandAction(
  brandId: string,
): Promise<ApiResult<CatalogBrand>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertUuid(brandId, pickLocaleText("ID thương hiệu không hợp lệ.", "Invalid brand ID.", locale));

    const response = await serverApiJson<CatalogBrandDto>(
      API_ENDPOINTS.backend.catalog.brands.adminDetail(brandId),
      pickLocaleText("Không thể tải chi tiết thương hiệu.", "Unable to load brand details.", locale),
    );

    return normalizeCatalogBrand(response);
  });
}

export async function createCatalogBrandAction(
  request: CreateCatalogBrandRequest,
): Promise<ApiResult<CatalogBrand>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const response = await serverApiJson<CatalogBrandDto>(
      API_ENDPOINTS.backend.catalog.brands.create,
      pickLocaleText("Không thể tạo thương hiệu.", "Unable to create brand.", locale),
      {
        json: request,
        method: "POST",
      },
    );

    return normalizeCatalogBrand(response);
  });
}

export async function updateCatalogBrandAction(
  brandId: string,
  request: UpdateCatalogBrandRequest,
): Promise<ApiResult<CatalogBrand>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertUuid(brandId, pickLocaleText("ID thương hiệu không hợp lệ.", "Invalid brand ID.", locale));

    const response = await serverApiJson<CatalogBrandDto>(
      API_ENDPOINTS.backend.catalog.brands.update(brandId),
      pickLocaleText("Không thể cập nhật thương hiệu.", "Unable to update brand.", locale),
      {
        json: request,
        method: "PATCH",
      },
    );

    return normalizeCatalogBrand(response);
  });
}

export async function disableCatalogBrandAction(
  brandId: string,
): Promise<ApiResult<CatalogBrand>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertUuid(brandId, pickLocaleText("ID thương hiệu không hợp lệ.", "Invalid brand ID.", locale));

    const response = await serverApiJson<CatalogBrandDto>(
      API_ENDPOINTS.backend.catalog.brands.disable(brandId),
      pickLocaleText("Không thể vô hiệu hóa thương hiệu.", "Unable to disable brand.", locale),
      {
        method: "POST",
      },
    );

    return normalizeCatalogBrand(response);
  });
}

export async function enableCatalogBrandAction(
  brandId: string,
): Promise<ApiResult<CatalogBrand>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertUuid(brandId, pickLocaleText("ID thương hiệu không hợp lệ.", "Invalid brand ID.", locale));

    const response = await serverApiJson<CatalogBrandDto>(
      API_ENDPOINTS.backend.catalog.brands.enable(brandId),
      pickLocaleText("Không thể kích hoạt thương hiệu.", "Unable to enable brand.", locale),
      {
        method: "POST",
      },
    );

    return normalizeCatalogBrand(response);
  });
}

export async function listCatalogCategoriesAction(): Promise<
  ApiResult<CatalogPagedResult<CatalogCategoryDetail>>
> {
  return serverApiResult(() => listCatalogCategories());
}

async function listCatalogCategories(): Promise<
  CatalogPagedResult<CatalogCategoryDetail>
> {
  const locale = await getServerLocale();
  const response = await serverApiJson<
    CatalogCategoryDetailResponse[] | CatalogCategoryListResponse
  >(
    API_ENDPOINTS.backend.catalog.categories.list(),
    pickLocaleText("Không thể tải danh sách danh mục.", "Unable to load categories.", locale),
  );

  return mapCatalogCategoryPagedResult(response);
}

export async function getAdminCatalogCategoriesAction(
  params: DataTableFetchParams<AdminCatalogCategoryFilterParams>,
): Promise<ApiResult<DataTableFetchResult<CatalogCategoryDetail>>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const queryParams: CatalogCategoryListParams = {
      isActive: params.filters?.isActive,
      keyword: params.keyword,
      page: params.page,
      pageSize: params.pageSize,
      sort: params.filters?.sort,
    };
    const response = await serverApiJson<CatalogCategoryListResponse>(
      API_ENDPOINTS.backend.catalog.categories.adminList(queryParams),
      pickLocaleText("Không thể tải danh sách danh mục.", "Unable to load categories.", locale),
    );
    const result = mapCatalogCategoryPagedResult(response, queryParams);

    return {
      data: result.data,
      totalItems: result.totalItems,
    };
  });
}

export async function getAdminCatalogCategoryAction(
  id: string,
): Promise<ApiResult<CatalogCategoryDetail>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertUuid(id, pickLocaleText("ID danh mục không hợp lệ.", "Invalid category ID.", locale));

    const response = await serverApiJson<CatalogCategoryDetailResponse>(
      API_ENDPOINTS.backend.catalog.categories.adminDetail(id),
      pickLocaleText("Không thể tải chi tiết danh mục.", "Unable to load category details.", locale),
    );

    return normalizeCatalogCategoryDetail(response);
  });
}

export async function getCatalogCategoryAction(
  id: string,
): Promise<ApiResult<CatalogCategoryDetail>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertUuid(id, pickLocaleText("ID danh mục không hợp lệ.", "Invalid category ID.", locale));

    const response = await serverApiJson<CatalogCategoryDetailResponse>(
      API_ENDPOINTS.backend.catalog.categories.detail(id),
      pickLocaleText("Không thể tải chi tiết danh mục.", "Unable to load category details.", locale),
    );

    return normalizeCatalogCategoryDetail(response);
  });
}

export async function listActiveCatalogCategoriesAction(): Promise<
  ApiResult<CatalogCategoryDetail[]>
> {
  return serverApiResult(async () => {
    const response = await listCatalogCategories();

    return response.data;
  });
}

export async function createCatalogCategoryAction(
  request: CreateCatalogCategoryRequest,
): Promise<ApiResult<CatalogCategoryDetail>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const response = await serverApiJson<CatalogCategoryDetailResponse>(
      API_ENDPOINTS.backend.catalog.categories.create,
      pickLocaleText("Không thể tạo danh mục.", "Unable to create category.", locale),
      {
        json: request,
        method: "POST",
      },
    );

    return normalizeCatalogCategoryDetail(response);
  });
}

export async function updateCatalogCategoryAction(
  id: string,
  request: UpdateCatalogCategoryRequest,
): Promise<ApiResult<CatalogCategoryDetail>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertUuid(id, pickLocaleText("ID danh mục không hợp lệ.", "Invalid category ID.", locale));

    const response = await serverApiJson<CatalogCategoryDetailResponse>(
      API_ENDPOINTS.backend.catalog.categories.update(id),
      pickLocaleText("Không thể cập nhật danh mục.", "Unable to update category.", locale),
      {
        json: request,
        method: "PATCH",
      },
    );

    return normalizeCatalogCategoryDetail(response);
  });
}

export async function listCatalogEquipmentTypesAction(
  params: CatalogEquipmentTypeListParams = {},
): Promise<ApiResult<CatalogPagedResult<CatalogEquipmentTypeListItem>>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const response = await serverApiJson<CatalogEquipmentTypeListResponse>(
      API_ENDPOINTS.backend.catalog.equipmentTypes.list(params),
      pickLocaleText("Không thể tải danh sách loại thiết bị.", "Unable to load equipment types.", locale),
    );

    return normalizeCatalogEquipmentTypeList(response, params);
  });
}

export async function getAdminCatalogEquipmentTypesAction(
  params: DataTableFetchParams<AdminCatalogEquipmentTypeFilterParams>,
): Promise<ApiResult<DataTableFetchResult<CatalogEquipmentTypeListItem>>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const queryParams: AdminCatalogEquipmentTypeListParams = {
      categoryId: params.filters?.categoryId,
      keyword: params.keyword,
      page: params.page,
      pageSize: params.pageSize,
      sort: params.filters?.sort,
      status: params.filters?.status,
    };

    const response = await serverApiJson<CatalogEquipmentTypeListResponse>(
      API_ENDPOINTS.backend.catalog.equipmentTypes.adminList(queryParams),
      pickLocaleText("Không thể tải danh sách loại thiết bị.", "Unable to load equipment types.", locale),
    );

    return {
      data: (response.items ?? []).map(normalizeCatalogEquipmentTypeListItem),
      totalItems: response.totalCount ?? 0,
    };
  });
}

export async function getAdminCatalogEquipmentTypeAction(
  id: string,
): Promise<ApiResult<CatalogEquipmentTypeDetail>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertUuid(id, pickLocaleText("ID loại thiết bị không hợp lệ.", "Invalid equipment type ID.", locale));

    const response = await serverApiJson<CatalogEquipmentTypeDetailDto>(
      API_ENDPOINTS.backend.catalog.equipmentTypes.adminDetail(id),
      pickLocaleText("Không thể tải chi tiết loại thiết bị.", "Unable to load equipment type details.", locale),
    );

    return normalizeCatalogEquipmentTypeDetail(response);
  });
}

export async function getCatalogEquipmentTypeAction(
  id: string,
): Promise<ApiResult<CatalogEquipmentTypeDetail>> {
  return getCatalogEquipmentType(id);
}

export async function getCatalogEquipmentTypeSchemaAction(
  equipmentTypeId: string,
): Promise<ApiResult<CatalogPublishedSpecSchema>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertUuid(equipmentTypeId, pickLocaleText("ID loại thiết bị không hợp lệ.", "Invalid equipment type ID.", locale));

    const response = await serverApiJson<CatalogPublishedSpecSchemaResponse>(
      API_ENDPOINTS.backend.catalog.equipmentTypes.currentSchema(
        equipmentTypeId,
      ),
      pickLocaleText(
        "Không thể tải schema hiện tại của loại thiết bị.",
        "Unable to load the current equipment type schema.",
        locale,
      ),
    );

    return normalizeCatalogPublishedSpecSchema(response);
  });
}

export async function getCatalogEquipmentTypeSchemaVersionAction(
  equipmentTypeId: string,
  version: number,
): Promise<ApiResult<CatalogPublishedSpecSchema>> {
  return getCatalogEquipmentTypeSchemaVersion(equipmentTypeId, version);
}

export async function validateCatalogSpecificationsAction(
  equipmentTypeId: string,
  request: ValidateCatalogSpecificationRequest,
): Promise<ApiResult<CatalogSpecificationValidationResult>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertUuid(equipmentTypeId, pickLocaleText("ID loại thiết bị không hợp lệ.", "Invalid equipment type ID.", locale));

    const response = await serverApiJson<CatalogSpecificationValidationResult>(
      API_ENDPOINTS.backend.catalog.equipmentTypes.validateSpecifications(
        equipmentTypeId,
      ),
      pickLocaleText(
        "Không thể validate thông số thiết bị.",
        "Unable to validate equipment specifications.",
        locale,
      ),
      {
        json: request,
        method: "POST",
      },
    );

    return normalizeCatalogValidationResult(response);
  });
}

export async function createCatalogEquipmentTypeAction(
  request: CreateCatalogEquipmentTypeRequest,
): Promise<ApiResult<CatalogEquipmentTypeDetail>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const response = await serverApiJson<CatalogEquipmentTypeDetailDto>(
      API_ENDPOINTS.backend.catalog.equipmentTypes.create,
      pickLocaleText("Không thể tạo loại thiết bị.", "Unable to create equipment type.", locale),
      {
        json: request,
        method: "POST",
      },
    );

    return normalizeCatalogEquipmentTypeDetail(response);
  });
}

export async function updateCatalogEquipmentTypeAction(
  id: string,
  request: UpdateCatalogEquipmentTypeRequest,
): Promise<ApiResult<CatalogEquipmentTypeDetail>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertUuid(id, pickLocaleText("ID loại thiết bị không hợp lệ.", "Invalid equipment type ID.", locale));

    const response = await serverApiJson<CatalogEquipmentTypeDetailDto>(
      API_ENDPOINTS.backend.catalog.equipmentTypes.update(id),
      pickLocaleText("Không thể cập nhật loại thiết bị.", "Unable to update equipment type.", locale),
      {
        json: request,
        method: "PATCH",
      },
    );

    return normalizeCatalogEquipmentTypeDetail(response);
  });
}

export async function publishCatalogEquipmentTypeAction(
  id: string,
): Promise<ApiResult<CatalogEquipmentTypeDetail>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertUuid(id, pickLocaleText("ID loại thiết bị không hợp lệ.", "Invalid equipment type ID.", locale));

    const response = await serverApiJson<CatalogEquipmentTypeDetailDto>(
      API_ENDPOINTS.backend.catalog.equipmentTypes.publish(id),
      pickLocaleText("Không thể publish loại thiết bị.", "Unable to publish equipment type.", locale),
      {
        method: "POST",
      },
    );

    return normalizeCatalogEquipmentTypeDetail(response);
  });
}

export async function disableCatalogEquipmentTypeAction(
  id: string,
): Promise<ApiResult<CatalogEquipmentTypeDetail>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertUuid(id, pickLocaleText("ID loại thiết bị không hợp lệ.", "Invalid equipment type ID.", locale));

    const response = await serverApiJson<CatalogEquipmentTypeDetailDto>(
      API_ENDPOINTS.backend.catalog.equipmentTypes.disable(id),
      pickLocaleText("Không thể disable loại thiết bị.", "Unable to disable equipment type.", locale),
      {
        method: "POST",
      },
    );

    return normalizeCatalogEquipmentTypeDetail(response);
  });
}

export async function listCatalogSpecSchemasAction(
  equipmentTypeId: string,
): Promise<ApiResult<CatalogSpecSchema[]>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertUuid(equipmentTypeId, pickLocaleText("ID loại thiết bị không hợp lệ.", "Invalid equipment type ID.", locale));

    const response = await serverApiJson<CatalogSpecSchema[]>(
      API_ENDPOINTS.backend.catalog.equipmentTypes.specSchemas(equipmentTypeId),
      pickLocaleText("Không thể tải danh sách version schema.", "Unable to load schema versions.", locale),
    );

    return (response ?? []).map(normalizeCatalogSpecSchema);
  });
}

export async function createCatalogSpecSchemaDraftAction(
  equipmentTypeId: string,
  definition: CatalogSpecDefinition,
): Promise<ApiResult<CatalogSpecSchema>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertUuid(equipmentTypeId, pickLocaleText("ID loại thiết bị không hợp lệ.", "Invalid equipment type ID.", locale));

    const response = await serverApiJson<CatalogSpecSchema>(
      API_ENDPOINTS.backend.catalog.equipmentTypes.specSchemas(equipmentTypeId),
      pickLocaleText("Không thể tạo draft schema.", "Unable to create draft schema.", locale),
      {
        json: definition,
        method: "POST",
      },
    );

    return normalizeCatalogSpecSchema(response);
  });
}

export async function getCatalogSpecSchemaAction(
  equipmentTypeId: string,
  version: number,
): Promise<ApiResult<CatalogSpecSchema>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertUuid(equipmentTypeId, pickLocaleText("ID loại thiết bị không hợp lệ.", "Invalid equipment type ID.", locale));
    assertSchemaVersion(version, locale);

    const response = await serverApiJson<CatalogSpecSchema>(
      API_ENDPOINTS.backend.catalog.equipmentTypes.specSchema(
        equipmentTypeId,
        version,
      ),
      pickLocaleText("Không thể tải schema version.", "Unable to load schema version.", locale),
    );

    return normalizeCatalogSpecSchema(response);
  });
}

export async function replaceCatalogSpecSchemaDraftAction(
  equipmentTypeId: string,
  version: number,
  definition: CatalogSpecDefinition,
): Promise<ApiResult<CatalogSpecSchema>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertUuid(equipmentTypeId, pickLocaleText("ID loại thiết bị không hợp lệ.", "Invalid equipment type ID.", locale));
    assertSchemaVersion(version, locale);

    const response = await serverApiJson<CatalogSpecSchema>(
      API_ENDPOINTS.backend.catalog.equipmentTypes.specSchema(
        equipmentTypeId,
        version,
      ),
      pickLocaleText("Không thể cập nhật draft schema.", "Unable to update draft schema.", locale),
      {
        json: definition,
        method: "PUT",
      },
    );

    return normalizeCatalogSpecSchema(response);
  });
}

export async function publishCatalogSpecSchemaDraftAction(
  equipmentTypeId: string,
  version: number,
): Promise<ApiResult<CatalogSpecSchema>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertUuid(equipmentTypeId, pickLocaleText("ID loại thiết bị không hợp lệ.", "Invalid equipment type ID.", locale));
    assertSchemaVersion(version, locale);

    const response = await serverApiJson<CatalogSpecSchema>(
      API_ENDPOINTS.backend.catalog.equipmentTypes.specSchemaPublish(
        equipmentTypeId,
        version,
      ),
      pickLocaleText("Không thể publish draft schema.", "Unable to publish draft schema.", locale),
      {
        method: "POST",
      },
    );

    return normalizeCatalogSpecSchema(response);
  });
}

function assertUuid(value: string, message: string) {
  if (!UUID_PATTERN.test(value)) {
    throw new ApiInputError(message);
  }
}

function normalizeCatalogBrandListParams<
  TParams extends CatalogBrandListParams,
>(params: TParams): TParams {
  const normalizedSort = normalizeCatalogBrandSort(params.sort);

  if (normalizedSort === params.sort) {
    return params;
  }

  return {
    ...params,
    sort: normalizedSort,
  };
}

function normalizeCatalogBrandSort(
  sort?: string,
): CatalogBrandSort | undefined {
  if (!sort) {
    return undefined;
  }

  return CATALOG_BRAND_SORT_VALUES.has(sort as CatalogBrandSort)
    ? (sort as CatalogBrandSort)
    : undefined;
}

function assertSchemaVersion(version: number, locale?: AppLocale) {
  if (!Number.isInteger(version) || version <= 0) {
    throw new ApiInputError(
      pickLocaleText("Version schema không hợp lệ.", "Invalid schema version.", locale),
    );
  }
}
