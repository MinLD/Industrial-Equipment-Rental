import "server-only";

import { z } from "zod";
import { API_ENDPOINTS } from "@/config/api-endpoints";
import { pickLocaleText } from "@/i18n/pure";
import { getServerLocale } from "@/i18n/server-locale";
import { parsePublicEquipmentListingListParams } from "@/lib/validations/public-equipment-search";
import { ApiError, ApiInputError } from "@/services/api-error";
import type { ApiResult } from "@/services/api-error";
import {
  assertInventoryId,
  parseInventoryRequest,
} from "@/services/inventory-validation";
import { serverApiJson, serverApiResult } from "@/services/server-api";
import type {
  EquipmentListing,
  EquipmentListingCalendar,
  InventoryCalendarRange,
  PublicEquipmentListingListParams,
  PublicEquipmentListingDetail,
  PublicEquipmentListingListResponse,
} from "@/types/inventory";

export async function getPublicEquipmentListing(
  id: string,
): Promise<ApiResult<PublicEquipmentListingDetail>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertInventoryId(id, locale);
    return serverApiJson<PublicEquipmentListingDetail>(
      API_ENDPOINTS.backend.inventory.equipmentListings.publicDetail(id),
      pickLocaleText(
        "Không thể tải chi tiết thiết bị.",
        "Unable to load equipment details.",
        locale,
      ),
    );
  });
}

export async function getPublicEquipmentListings(
  params: PublicEquipmentListingListParams = {},
): Promise<ApiResult<PublicEquipmentListingListResponse>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const request = parsePublicEquipmentListingListParams(params);
    try {
      return await serverApiJson<PublicEquipmentListingListResponse>(
        API_ENDPOINTS.backend.inventory.equipmentListings.publicList(request),
        pickLocaleText(
          "Không thể tải danh sách thiết bị.",
          "Unable to load equipment listings.",
          locale,
        ),
      );
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return {
          items: [],
          page: request.page ?? 1,
          pageSize: request.pageSize ?? 20,
          totalCount: 0,
          totalPages: 1,
        };
      }
      throw error;
    }
  });
}

export async function getOwnEquipmentListing(
  id: string,
): Promise<ApiResult<EquipmentListing>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertInventoryId(id, locale);
    return serverApiJson<EquipmentListing>(
      API_ENDPOINTS.backend.inventory.equipmentListings.detail(id),
      pickLocaleText(
        "Không thể tải chi tiết sản phẩm.",
        "Unable to load product details.",
        locale,
      ),
    );
  });
}

export async function getOwnEquipmentListingCalendar(
  id: string,
  range: InventoryCalendarRange,
): Promise<ApiResult<EquipmentListingCalendar>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertInventoryId(id, locale);
    const dateSchema = z.iso.date();
    const parsed = {
      from: parseInventoryRequest(dateSchema, range.from, locale),
      to: parseInventoryRequest(dateSchema, range.to, locale),
    };
    if (parsed.to < parsed.from)
      throw new ApiInputError(
        pickLocaleText(
          "Ngày kết thúc phải từ ngày bắt đầu trở đi.",
          "End date must be on or after the start date.",
          locale,
        ),
      );
    return serverApiJson<EquipmentListingCalendar>(
      API_ENDPOINTS.backend.inventory.equipmentListings.calendar(id, parsed),
      pickLocaleText(
        "Không thể tải lịch sử dụng sản phẩm.",
        "Unable to load product availability calendar.",
        locale,
      ),
    );
  });
}
