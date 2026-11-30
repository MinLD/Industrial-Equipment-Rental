"use server";

import { revalidatePath } from "next/cache";

import { API_ENDPOINTS } from "@/config/api-endpoints";
import { pickLocaleText } from "@/i18n/pure";
import { getServerLocale } from "@/i18n/server-locale";
import {
  updateWarehouseDeliveryPolicyRequestSchema,
  warehouseDeliveryPolicyResponseSchema,
  warehouseRequestSchema,
  warehouseResponseSchema,
  type UpdateWarehouseDeliveryPolicyRequest,
  type Warehouse,
  type WarehouseDeliveryPolicy,
  type WarehouseRequest,
} from "@/lib/validations/warehouse";
import { ApiError, ApiInputError, type ApiResult } from "@/services/api-error";
import { serverApiJson, serverApiResult } from "@/services/server-api";

export async function getOwnWarehouseAction(): Promise<ApiResult<Warehouse | null>> {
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
}

export async function saveOwnWarehouseAction(
  request: WarehouseRequest,
): Promise<ApiResult<Warehouse>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const parsed = warehouseRequestSchema.safeParse(request);
    if (!parsed.success) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path.join(".");
        (fieldErrors[field] ??= []).push(issue.message);
      }
      throw new ApiInputError(
        pickLocaleText(
          "Vui lòng kiểm tra thông tin địa chỉ kho.",
          "Please check the warehouse address information.",
          locale,
        ),
        fieldErrors,
      );
    }

    const response = await serverApiJson<unknown>(
      API_ENDPOINTS.backend.inventory.warehouse.me,
      pickLocaleText("Không thể lưu địa chỉ kho.", "Unable to save warehouse address.", locale),
      { method: "PUT", json: parsed.data },
    );
    const updated = warehouseResponseSchema.parse(response);
    revalidatePath("/own/warehouse");
    revalidatePath("/own/account");
    return updated;
  });
}

export async function getOwnWarehouseDeliveryPolicyAction(
  supplierId: string,
): Promise<ApiResult<WarehouseDeliveryPolicy | null>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    try {
      const response = await serverApiJson<unknown>(
        API_ENDPOINTS.backend.inventory.warehouse.deliveryPolicy(supplierId),
        pickLocaleText(
          "Không thể tải chính sách giao nhận kho.",
          "Unable to load warehouse delivery policy.",
          locale,
        ),
      );
      return warehouseDeliveryPolicyResponseSchema.parse(response);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return null;
      }
      throw error;
    }
  });
}

export async function saveOwnWarehouseDeliveryPolicyAction(
  request: UpdateWarehouseDeliveryPolicyRequest,
): Promise<ApiResult<WarehouseDeliveryPolicy>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const parsed = updateWarehouseDeliveryPolicyRequestSchema.safeParse(request);
    if (!parsed.success) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path.join(".");
        (fieldErrors[field] ??= []).push(issue.message);
      }
      throw new ApiInputError(
        pickLocaleText(
          "Vui lòng kiểm tra cấu hình chính sách giao nhận.",
          "Please check the delivery policy configuration.",
          locale,
        ),
        fieldErrors,
      );
    }

    const response = await serverApiJson<unknown>(
      API_ENDPOINTS.backend.inventory.warehouse.myDeliveryPolicy,
      pickLocaleText(
        "Không thể lưu chính sách giao nhận kho.",
        "Unable to save warehouse delivery policy.",
        locale,
      ),
      { method: "PUT", json: parsed.data },
    );
    const updated = warehouseDeliveryPolicyResponseSchema.parse(response);
    revalidatePath("/own/warehouse");
    revalidatePath("/own/account");
    return updated;
  });
}
