import "server-only";

import { cache } from "react";
import { API_ENDPOINTS } from "@/config/api-endpoints";
import { pickLocaleText } from "@/i18n/pure";
import { getServerLocale } from "@/i18n/server-locale";
import { warehouseResponseSchema, type Warehouse } from "@/lib/validations/warehouse";
import { ApiError, type ApiResult } from "@/services/api-error";
import { serverApiJson, serverApiResult } from "@/services/server-api";

// Share a warehouse read within one server render; explicit actions still read fresh data.
export const getOwnWarehouseForServer = cache(async (): Promise<ApiResult<Warehouse | null>> => {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    try {
      const response = await serverApiJson<unknown>(
        API_ENDPOINTS.backend.inventory.warehouse.me,
        pickLocaleText("Không thể tải địa chỉ kho.", "Unable to load warehouse address.", locale),
      );
      return warehouseResponseSchema.parse(response);
    } catch (error) {
      // Only the documented missing-warehouse error allows initial setup.
      if (error instanceof ApiError && error.status === 404) {
        const body = error.responseBody as { code?: unknown; title?: unknown } | undefined;
        if (body?.code === "WAREHOUSE_NOT_FOUND" || body?.title === "WAREHOUSE_NOT_FOUND") {
          return null;
        }
      }
      throw error;
    }
  });
});
