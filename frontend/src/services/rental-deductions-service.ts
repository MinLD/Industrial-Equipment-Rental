import { API_ENDPOINTS } from "@/config/api-endpoints";
import { pickLocaleText } from "../i18n/pure.ts";
import { authApiClientJson } from "@/services/api-client";
import { ApiError, type ApiResult } from "@/services/api-error";
import type {
  DamageLevel,
  DisputeDetailDto,
  ResolveDisputeRequest,
  ResolveDisputeResponse,
  RespondDeductionRequest,
  RespondDeductionResponse,
  SubmitDeductionRequest,
  SubmitDeductionResponse,
} from "@/types/rental-deductions";

export const DEFAULT_DAMAGE_LEVELS: DamageLevel[] = [
  {
    level: 0,
    get name() {
      return pickLocaleText("Không hư", "No damage");
    },
    get description() {
      return pickLocaleText(
        "Máy nguyên vẹn, không khấu trừ.",
        "Equipment intact, no deduction.",
      );
    },
    percent: 0,
  },
  {
    level: 1,
    get name() {
      return pickLocaleText("Nhẹ", "Minor");
    },
    get description() {
      return pickLocaleText(
        "Hư hại nhẹ, không ảnh hưởng vận hành.",
        "Minor damage, does not affect operation.",
      );
    },
    percent: 10,
  },
  {
    level: 2,
    get name() {
      return pickLocaleText("Vừa", "Moderate");
    },
    get description() {
      return pickLocaleText(
        "Hư hại vừa, cần sửa chữa.",
        "Moderate damage, repair required.",
      );
    },
    percent: 30,
  },
  {
    level: 3,
    get name() {
      return pickLocaleText("Nặng", "Severe");
    },
    get description() {
      return pickLocaleText(
        "Hư hại nặng, sửa chữa tốn kém.",
        "Severe damage, costly repair required.",
      );
    },
    percent: 50,
  },
  {
    level: 4,
    get name() {
      return pickLocaleText("Hỏng hoàn toàn", "Total loss");
    },
    get description() {
      return pickLocaleText(
        "Hỏng hóc hoàn toàn, không thể khắc phục.",
        "Completely damaged, beyond repair.",
      );
    },
    percent: 100,
  },
];

export async function getDamageLevels(): Promise<ApiResult<DamageLevel[]>> {
  try {
    const response = await authApiClientJson<DamageLevel[]>(
      API_ENDPOINTS.backend.rental.damageLevels,
      { cache: "no-store" },
    );
    return { success: true, data: response };
  } catch (error) {
    if (error instanceof ApiError) return { success: false, error: error.details };
    return {
      success: false,
      error: {
        status: 500,
        message: pickLocaleText(
          "Không thể tải bảng mức độ hư hại thiết bị.",
          "Unable to load equipment damage levels.",
        ),
        fieldErrors: {},
      },
    };
  }
}

function getIdempotencyHeader(key?: string): Record<string, string> {
  const finalKey = key?.trim() || crypto.randomUUID();
  return { "Idempotency-Key": finalKey };
}

export async function proposeRentalDeduction(
  itemId: string,
  payload: SubmitDeductionRequest,
  idempotencyKey?: string,
): Promise<ApiResult<SubmitDeductionResponse>> {
  try {
    const response = await authApiClientJson<SubmitDeductionResponse>(
      API_ENDPOINTS.backend.rental.itemDeductions(itemId),
      {
        method: "POST",
        headers: getIdempotencyHeader(idempotencyKey),
        json: payload,
      },
    );
    return { success: true, data: response };
  } catch (error) {
    if (error instanceof ApiError) return { success: false, error: error.details };
    return {
      success: false,
      error: {
        status: 500,
        message: pickLocaleText(
          "Không thể gửi đề nghị khấu trừ tiền cọc.",
          "Unable to submit deposit deduction proposal.",
        ),
        fieldErrors: {},
      },
    };
  }
}

export async function respondRentalDeduction(
  itemId: string,
  payload: RespondDeductionRequest,
  idempotencyKey?: string,
): Promise<ApiResult<RespondDeductionResponse>> {
  try {
    const response = await authApiClientJson<RespondDeductionResponse>(
      API_ENDPOINTS.backend.rental.itemDeductionResponse(itemId),
      {
        method: "POST",
        headers: getIdempotencyHeader(idempotencyKey),
        json: payload,
      },
    );
    return { success: true, data: response };
  } catch (error) {
    if (error instanceof ApiError) return { success: false, error: error.details };
    return {
      success: false,
      error: {
        status: 500,
        message: pickLocaleText(
          "Không thể gửi phản hồi đề nghị khấu trừ.",
          "Unable to submit deduction response.",
        ),
        fieldErrors: {},
      },
    };
  }
}

export async function getRentalDeductionDispute(
  itemId: string,
): Promise<ApiResult<DisputeDetailDto>> {
  try {
    const response = await authApiClientJson<DisputeDetailDto>(
      API_ENDPOINTS.backend.rental.itemDeductionDispute(itemId),
      { cache: "no-store" },
    );
    return { success: true, data: response };
  } catch (error) {
    if (error instanceof ApiError) return { success: false, error: error.details };
    return {
      success: false,
      error: {
        status: 500,
        message: pickLocaleText(
          "Không thể tải thông tin tranh chấp cọc.",
          "Unable to load deposit dispute details.",
        ),
        fieldErrors: {},
      },
    };
  }
}

export async function resolveRentalDeductionDispute(
  itemId: string,
  payload: ResolveDisputeRequest,
  idempotencyKey?: string,
): Promise<ApiResult<ResolveDisputeResponse>> {
  try {
    const response = await authApiClientJson<ResolveDisputeResponse>(
      API_ENDPOINTS.backend.rental.itemDeductionResolution(itemId),
      {
        method: "POST",
        headers: getIdempotencyHeader(idempotencyKey),
        json: payload,
      },
    );
    return { success: true, data: response };
  } catch (error) {
    if (error instanceof ApiError) return { success: false, error: error.details };
    return {
      success: false,
      error: {
        status: 500,
        message: pickLocaleText(
          "Không thể phân xử tranh chấp cọc.",
          "Unable to resolve deposit dispute.",
        ),
        fieldErrors: {},
      },
    };
  }
}
