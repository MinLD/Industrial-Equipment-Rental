import { API_ENDPOINTS } from "@/config/api-endpoints";
import { pickLocaleText } from "../i18n/pure.ts";
import { authApiClientJson } from "@/services/api-client";
import { ApiError } from "@/services/api-error";
import type {
  CurrentUserCitizenIdResponse,
  CurrentUserResponse,
  ExternalLoginResponse,
} from "@/types/auth";
import {
  type ApiValueResult,
  unwrapApiValue,
} from "@/utils/api-result";

export async function getCurrentUserCitizenId(signal?: AbortSignal) {
  const response = await authApiClientJson<CurrentUserCitizenIdResponse>(
    API_ENDPOINTS.backend.currentUser.citizenId,
    { cache: "no-store", signal },
  );

  if (!response?.citizenId) {
    throw new Error(
      pickLocaleText(
        "Bạn chưa cập nhật CCCD/CMND.",
        "You have not updated your Citizen ID yet.",
      ),
    );
  }
  if (
    typeof response.citizenId !== "string" ||
    !/^\d{12}$/.test(response.citizenId)
  ) {
    throw new Error(
      pickLocaleText(
        "Không thể đọc CCCD/CMND. Vui lòng thử lại.",
        "Unable to read Citizen ID. Please try again.",
      ),
    );
  }
  return response.citizenId;
}

export function getExternalLogins() {
  return authApiClientJson<
    ApiValueResult<ExternalLoginResponse[]> | ExternalLoginResponse[]
  >(API_ENDPOINTS.backend.currentUser.externalLogins)
    .then((response) => unwrapApiValue<ExternalLoginResponse[]>(response))
    .catch((error) => {
      if (error instanceof ApiError && error.status === 404) {
        return [];
      }
      throw error;
    });
}

export function unlinkExternalLogin(provider: string) {
  return authApiClientJson<void>(
    API_ENDPOINTS.backend.currentUser.externalLogin(provider),
    {
      method: "DELETE",
    },
  );
}
export function linkGoogleExternalLogin(idToken: string) {
  return authApiClientJson<void>(
    API_ENDPOINTS.backend.currentUser.externalLoginLink("Google"),
    {
      json: {
        idToken,
      },
      method: "POST",
    },
  );
}
export type UpdateContactInfoRequest = {
  fullName: string;
  phoneNumber: string;
};

export function updateCurrentUserContactInfo(
  payload: UpdateContactInfoRequest,
  expectedUserId?: string,
  signal?: AbortSignal,
): Promise<CurrentUserResponse> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (expectedUserId && expectedUserId.trim()) {
    headers["X-Expected-User-Id"] = expectedUserId.trim();
  }

  return authApiClientJson<CurrentUserResponse>(
    API_ENDPOINTS.backend.currentUser.profile,
    {
      method: "PATCH",
      headers,
      json: {
        fullName: payload.fullName.trim(),
        phoneNumber: payload.phoneNumber.trim(),
      },
      signal,
    },
  );
}
