"use server";

import { z } from "zod";

import { ApiInputError } from "@/services/api-error";
import type { ApiResult } from "@/services/api-error";
import { API_ENDPOINTS } from "@/config/api-endpoints";
import type { AppLocale } from "@/i18n/locales";
import { pickLocaleText } from "@/i18n/pure";
import { getServerLocale } from "@/i18n/server-locale";
import {
  adminOrganizationDetailSchema,
  adminOrganizationHistoryQuerySchema,
  adminOrganizationHistorySchema,
  adminOrganizationListSchema,
  adminOrganizationsQuerySchema,
  adminOrganizationReasonSchema,
} from "@/lib/validations/admin-organizations";
import { serverApiJson, serverApiResult } from "@/services/server-api";
import type {
  AdminOrganizationDetail,
  AdminOrganizationHistoryResult,
  AdminOrganizationSummary,
  AdminOrganizationsFilters,
} from "@/types/admin-organizations";
import type {
  DataTableFetchParams,
  DataTableFetchResult,
} from "@/types/data-table";

function resolveValidationErrorMessage(
  issue: { code: string; path: readonly PropertyKey[] } | undefined,
  fallback: string,
  locale: AppLocale,
): string {
  if (!issue) {
    return fallback;
  }

  const field = issue.path[0];
  if (field === "search" && issue.code === "too_big") {
    return pickLocaleText(
      "Tìm kiếm tối đa 200 ký tự.",
      "Search must be at most 200 characters.",
      locale,
    );
  }
  if (field === "reason" && issue.code === "too_small") {
    return pickLocaleText(
      "Vui lòng nhập lý do.",
      "Please enter a reason.",
      locale,
    );
  }
  if (field === "reason" && issue.code === "too_big") {
    return pickLocaleText(
      "Lý do tối đa 500 ký tự.",
      "Reason must be at most 500 characters.",
      locale,
    );
  }

  return fallback;
}

export async function getAdminOrganizationsAction(
  params: DataTableFetchParams<AdminOrganizationsFilters>,
): Promise<ApiResult<DataTableFetchResult<AdminOrganizationSummary>>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const t = (vi: string, en: string) => pickLocaleText(vi, en, locale);
    const query = adminOrganizationsQuerySchema.safeParse({
      page: params.page,
      pageSize: params.pageSize,
      search: params.keyword,
      status: params.filters?.status,
    });

    if (!query.success) {
      throw new ApiInputError(
        resolveValidationErrorMessage(
          query.error.issues[0],
          t("Bộ lọc không hợp lệ.", "Invalid filter parameters."),
          locale,
        ),
      );
    }

    const data = await serverApiJson<unknown>(
      API_ENDPOINTS.backend.adminOrganizations.list(query.data),
      t("Không thể tải danh sách tổ chức.", "Unable to load organizations."),
    );
    const parsed = adminOrganizationListSchema.safeParse(data);

    if (!parsed.success) {
      throw new Error(
        t("Dữ liệu danh sách tổ chức không hợp lệ.", "Invalid organization list data."),
      );
    }

    return { data: parsed.data.items, totalItems: parsed.data.totalCount };
  });
}

export async function getAdminOrganizationDetailAction(
  id: string,
): Promise<ApiResult<AdminOrganizationDetail>> {
  return serverApiResult(() => getAdminOrganizationDetail(id));
}

async function getAdminOrganizationDetail(
  id: string,
): Promise<AdminOrganizationDetail> {
  const locale = await getServerLocale();
  const t = (vi: string, en: string) => pickLocaleText(vi, en, locale);
  if (!z.uuid().safeParse(id).success) {
    throw new ApiInputError(t("ID tổ chức không hợp lệ.", "Invalid organization ID."));
  }

  const data = await serverApiJson<unknown>(
    API_ENDPOINTS.backend.adminOrganizations.detail(id),
    t("Không thể tải chi tiết tổ chức.", "Unable to load organization details."),
  );
  const parsed = adminOrganizationDetailSchema.safeParse(data);

  if (!parsed.success) {
    throw new Error(
      t("Dữ liệu hồ sơ tổ chức không hợp lệ.", "Invalid organization profile data."),
    );
  }

  return parsed.data;
}

export async function getAdminOrganizationHistoryAction(
  id: string,
  params: {
    page?: number;
    pageSize?: number;
    search?: string;
  },
): Promise<ApiResult<AdminOrganizationHistoryResult>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const t = (vi: string, en: string) => pickLocaleText(vi, en, locale);
    if (!z.uuid().safeParse(id).success) {
      throw new ApiInputError(t("ID tổ chức không hợp lệ.", "Invalid organization ID."));
    }

    const query = adminOrganizationHistoryQuerySchema.safeParse({
      page: params.page,
      pageSize: params.pageSize,
      search: params.search,
    });

    if (!query.success) {
      throw new ApiInputError(
        resolveValidationErrorMessage(
          query.error.issues[0],
          t("Bộ lọc lịch sử không hợp lệ.", "Invalid history filter parameters."),
          locale,
        ),
      );
    }

    const data = await serverApiJson<unknown>(
      API_ENDPOINTS.backend.adminOrganizations.history(id, query.data),
      t("Không thể tải lịch sử tổ chức.", "Unable to load organization history."),
    );
    const parsed = adminOrganizationHistorySchema.safeParse(data);

    if (!parsed.success) {
      throw new Error(
        t("Dữ liệu lịch sử tổ chức không hợp lệ.", "Invalid organization history data."),
      );
    }

    return parsed.data;
  });
}

export async function approveAdminOrganizationAction(
  id: string,
): Promise<ApiResult<AdminOrganizationDetail>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const t = (vi: string, en: string) => pickLocaleText(vi, en, locale);
    if (!z.uuid().safeParse(id).success) {
      throw new ApiInputError(t("ID tổ chức không hợp lệ.", "Invalid organization ID."));
    }

    const data = await serverApiJson<unknown>(
      API_ENDPOINTS.backend.adminOrganizations.approve(id),
      t("Không thể duyệt hồ sơ tổ chức.", "Unable to approve organization profile."),
      { method: "PATCH" },
    );
    return parseOrganizationMutationDetail(
      id,
      data,
      t(
        "Dữ liệu hồ sơ tổ chức sau khi duyệt không hợp lệ.",
        "Invalid organization profile data after approval.",
      ),
    );
  });
}

export async function rejectAdminOrganizationAction(
  id: string,
  reason: string,
): Promise<ApiResult<AdminOrganizationDetail>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const t = (vi: string, en: string) => pickLocaleText(vi, en, locale);
    if (!z.uuid().safeParse(id).success) {
      throw new ApiInputError(t("ID tổ chức không hợp lệ.", "Invalid organization ID."));
    }

    const parsedRequest = adminOrganizationReasonSchema.safeParse({ reason });

    if (!parsedRequest.success) {
      throw new ApiInputError(
        resolveValidationErrorMessage(
          parsedRequest.error.issues[0],
          t("Lý do từ chối không hợp lệ.", "Invalid rejection reason."),
          locale,
        ),
      );
    }

    const data = await serverApiJson<unknown>(
      API_ENDPOINTS.backend.adminOrganizations.reject(id),
      t("Không thể từ chối hồ sơ tổ chức.", "Unable to reject organization profile."),
      {
        body: JSON.stringify(parsedRequest.data),
        headers: { "Content-Type": "application/json" },
        method: "PATCH",
      },
    );
    return parseOrganizationMutationDetail(
      id,
      data,
      t(
        "Dữ liệu hồ sơ tổ chức sau khi từ chối không hợp lệ.",
        "Invalid organization profile data after rejection.",
      ),
    );
  });
}

export async function suspendAdminOrganizationAction(
  id: string,
  reason: string,
): Promise<ApiResult<AdminOrganizationDetail>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const t = (vi: string, en: string) => pickLocaleText(vi, en, locale);
    if (!z.uuid().safeParse(id).success) {
      throw new ApiInputError(t("ID tổ chức không hợp lệ.", "Invalid organization ID."));
    }

    const parsedRequest = adminOrganizationReasonSchema.safeParse({ reason });

    if (!parsedRequest.success) {
      throw new ApiInputError(
        resolveValidationErrorMessage(
          parsedRequest.error.issues[0],
          t("Lý do tạm khóa không hợp lệ.", "Invalid suspension reason."),
          locale,
        ),
      );
    }

    const data = await serverApiJson<unknown>(
      API_ENDPOINTS.backend.adminOrganizations.suspend(id),
      t("Không thể tạm khóa tổ chức.", "Unable to suspend organization."),
      {
        body: JSON.stringify(parsedRequest.data),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      },
    );
    return parseOrganizationMutationDetail(
      id,
      data,
      t(
        "Dữ liệu tổ chức sau khi tạm khóa không hợp lệ.",
        "Invalid organization data after suspension.",
      ),
    );
  });
}

export async function activateAdminOrganizationAction(
  id: string,
): Promise<ApiResult<AdminOrganizationDetail>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const t = (vi: string, en: string) => pickLocaleText(vi, en, locale);
    if (!z.uuid().safeParse(id).success) {
      throw new ApiInputError(t("ID tổ chức không hợp lệ.", "Invalid organization ID."));
    }

    const data = await serverApiJson<unknown>(
      API_ENDPOINTS.backend.adminOrganizations.activate(id),
      t("Không thể mở khóa tổ chức.", "Unable to activate organization."),
      { method: "POST" },
    );
    return parseOrganizationMutationDetail(
      id,
      data,
      t(
        "Dữ liệu tổ chức sau khi mở khóa không hợp lệ.",
        "Invalid organization data after activation.",
      ),
    );
  });
}

async function parseOrganizationMutationDetail(
  id: string,
  data: unknown,
  invalidMessage: string,
) {
  if (data === undefined) {
    return getAdminOrganizationDetail(id);
  }

  const parsed = adminOrganizationDetailSchema.safeParse(data);

  if (!parsed.success) {
    throw new Error(invalidMessage);
  }

  return parsed.data;
}
