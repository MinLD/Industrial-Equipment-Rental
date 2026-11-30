"use server";

import { z } from "zod";

import { ApiInputError, getApiFieldErrors } from "@/services/api-error";
import type { ApiResult } from "@/services/api-error";
import { API_ENDPOINTS } from "@/config/api-endpoints";
import type { AppLocale } from "@/i18n/locales";
import { pickLocaleText } from "@/i18n/pure";
import { getServerLocale } from "@/i18n/server-locale";
import {
  serverApiJson,
  serverApiOk,
  serverApiResult,
} from "@/services/server-api";
import type {
  AdminRoleOption,
  AdminUserRow,
  AdminUsersFilterParams,
  CreateAdminUserRequest,
  UpdateAdminUserRequest,
} from "@/types/admin-users";
import type {
  DataTableFetchParams,
  DataTableFetchResult,
} from "@/types/data-table";
import { type ApiValueResult, unwrapApiValue } from "@/utils/api-result";
import { isOwnerUser } from "@/utils/auth-user";
import { createAdminUserRequestSchema } from "@/lib/validations/admin-users";
type AdminUserListItemDto = {
  createdAtUtc?: string;
  email?: string | null;
  fullName?: string | null;
  id?: string;
  isActive?: boolean;
  roles?: string[] | null;
};

type AdminUserDetailDto = AdminUserListItemDto & {
  avatarMediaId?: string | null;
  avatarUrl?: string | null;
  avatarURL?: string | null;
  avatarPreviewUrl?: string | null;
  previewUrl?: string | null;
  citizenId?: string | null;
  dateOfBirth?: string | null;
  globalRoles?: string[] | null;
  phoneNumber?: string | null;
};

type AdminUserListApiResponse = {
  items?: AdminUserListItemDto[] | null;
  page?: number;
  pageSize?: number;
  totalCount?: number;
  totalPages?: number;
};

type AdminUserDetailApiResponse =
  AdminUserDetailDto | ApiValueResult<AdminUserDetailDto>;

type AdminRolesApiResponse =
  AdminRoleOption[] | ApiValueResult<AdminRoleOption[]>;

type RawAdminRoleOption = Partial<AdminRoleOption> & {
  Description?: string | null;
  Id?: string | null;
  Name?: string | null;
  roleId?: string | null;
  roleName?: string | null;
};

function createUpdateAdminUserRequestSchema(locale: AppLocale) {
  return z.object({
    avatarMediaId: z.string().nullable().optional(),
    citizenId: z
      .string()
      .trim()
      .nullable()
      .optional()
      .refine((value) => !value || /^\d{12}$/.test(value), {
        message: pickLocaleText(
          "CCCD/CMND phải gồm 12 chữ số.",
          "Citizen ID must be 12 digits.",
          locale,
        ),
      }),
    dateOfBirth: z.string().nullable().optional(),
    email: z
      .string()
      .email(pickLocaleText("Email không hợp lệ.", "Invalid email address.", locale))
      .nullable()
      .optional(),
    fullName: z
      .string()
      .trim()
      .min(1, pickLocaleText("Vui lòng nhập họ tên.", "Please enter full name.", locale)),
    isActive: z.boolean().nullable().optional(),
    phoneNumber: z
      .string()
      .trim()
      .nullable()
      .optional()
      .refine((value) => !value || /^(0|\+84)\d{9}$/.test(value), {
        message: pickLocaleText(
          "Số điện thoại không hợp lệ.",
          "Invalid phone number.",
          locale,
        ),
      }),
    removeAvatar: z.boolean(),
    roleIds: z.array(z.string()).nullable().optional(),
  });
}

export async function getUsersAction(
  params: DataTableFetchParams<AdminUsersFilterParams>,
): Promise<ApiResult<DataTableFetchResult<AdminUserRow>>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const response = await serverApiJson<AdminUserListApiResponse>(
      API_ENDPOINTS.backend.adminUsers.list({
        keyword: params.keyword,
        page: params.page,
        pageSize: params.pageSize,
      }),
      pickLocaleText("Không thể tải danh sách user.", "Unable to load users.", locale),
    );

    return {
      data: (response.items ?? []).map((item) => mapAdminUserListItem(item, locale)),
      totalItems: response.totalCount ?? 0,
    };
  });
}

export async function getUserDetailAction(id: string) {
  return serverApiResult(() => getUserDetail(id));
}

async function getUserDetail(id: string) {
  const locale = await getServerLocale();
  const response = await serverApiJson<AdminUserDetailApiResponse>(
    API_ENDPOINTS.backend.adminUsers.detail(id),
    pickLocaleText("Không thể tải chi tiết user.", "Unable to load user details.", locale),
  );

  return mapAdminUserDetail(unwrapApiValue<AdminUserDetailDto>(response), locale);
}

export async function createUserAction(request: CreateAdminUserRequest) {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const parsedRequest = createAdminUserRequestSchema.safeParse(
      sanitizeCreateUserRequest(request),
    );

    if (!parsedRequest.success) {
      throw new ApiInputError(
        getValidationErrorMessage(parsedRequest.error.flatten(), locale),
        getApiFieldErrors({
          errors: parsedRequest.error.flatten().fieldErrors,
        }),
      );
    }

    const response = await serverApiOk(
      API_ENDPOINTS.backend.adminUsers.create,
      pickLocaleText("Không thể tạo user.", "Unable to create user.", locale),
      {
        json: parsedRequest.data,
        method: "POST",
      },
    );

    return response.json() as Promise<string>;
  });
}

export async function updateUserAction(
  id: string,
  request: UpdateAdminUserRequest,
) {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    if (request.roleIds && request.roleIds.length > 0) {
      const existingUser = await getUserDetail(id);
      if (isOwnerUser(existingUser)) {
        throw new ApiInputError(
          pickLocaleText(
            "Không thể thay đổi vai trò của người dùng có vai trò Owner.",
            "Cannot change roles of a user with the Owner role.",
            locale,
          ),
        );
      }
    }

    const parsedRequest = createUpdateAdminUserRequestSchema(locale).safeParse(
      sanitizeUpdateUserRequest(request),
    );
    if (!parsedRequest.success) {
      throw new ApiInputError(
        getValidationErrorMessage(parsedRequest.error.flatten(), locale),
        getApiFieldErrors({
          errors: parsedRequest.error.flatten().fieldErrors,
        }),
      );
    }

    await serverApiOk(
      API_ENDPOINTS.backend.adminUsers.update(id),
      pickLocaleText("Không thể cập nhật user.", "Unable to update user.", locale),
      {
        json: parsedRequest.data,
        method: "PUT",
      },
    );

    return getUserDetail(id);
  });
}

export async function lockUserAction(id: string) {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    await serverApiOk(
      API_ENDPOINTS.backend.adminUsers.suspend(id),
      pickLocaleText("Không thể tạm khóa user.", "Unable to suspend user.", locale),
      {
        method: "POST",
      },
    );
  });
}

export async function unlockUserAction(id: string) {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    await serverApiOk(
      API_ENDPOINTS.backend.adminUsers.activate(id),
      pickLocaleText("Không thể mở khóa user.", "Unable to activate user.", locale),
      {
        method: "POST",
      },
    );
  });
}

export async function getAdminRolesAction() {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const response = await serverApiJson<AdminRolesApiResponse>(
      API_ENDPOINTS.backend.adminUsers.roles,
      pickLocaleText("Không thể tải danh sách vai trò.", "Unable to load roles.", locale),
    );

    return unwrapApiValue<RawAdminRoleOption[]>(response)
      .map(normalizeRoleOption)
      .filter((role): role is AdminRoleOption => Boolean(role));
  });
}

function mapAdminUserListItem(
  user: AdminUserListItemDto,
  locale?: AppLocale,
): AdminUserRow {
  const roles = user.roles?.filter(Boolean) ?? [];

  return {
    createdAtUtc: user.createdAtUtc,
    email: user.email ?? "-",
    globalRoles: roles,
    id: user.id ?? "",
    name:
      user.fullName?.trim() ||
      user.email ||
      pickLocaleText("Chưa có tên", "Unnamed", locale),
    role: roles.join(", ") || undefined,
    status: user.isActive ? "active" : "locked",
  };
}

function mapAdminUserDetail(
  user: AdminUserDetailDto,
  locale?: AppLocale,
): AdminUserRow {
  const rawRoles =
    user.globalRoles && user.globalRoles.length > 0
      ? user.globalRoles
      : (user.roles ?? []);
  const globalRoles = rawRoles.filter(Boolean);
  const avatarUrl =
    user.avatarUrl ??
    user.avatarURL ??
    user.avatarPreviewUrl ??
    user.previewUrl;

  return {
    avatarMediaId: isUuid(user.avatarMediaId) ? user.avatarMediaId : undefined,
    avatarUrl: avatarUrl || undefined,
    citizenId: user.citizenId ?? undefined,
    createdAtUtc: user.createdAtUtc,
    dateOfBirth: user.dateOfBirth ?? undefined,
    email: user.email ?? "-",
    globalRoles,
    id: user.id ?? "",
    name:
      user.fullName?.trim() ||
      user.email ||
      pickLocaleText("Chưa có tên", "Unnamed", locale),
    phone: user.phoneNumber?.trim(),
    role: globalRoles.length ? globalRoles.join(", ") : undefined,
    status: user.isActive ? "active" : "locked",
  };
}

function sanitizeCreateUserRequest(
  request: CreateAdminUserRequest,
): CreateAdminUserRequest {
  return {
    ...request,
    roleIds: normalizeRoleIds(request.roleIds) ?? [],
  };
}

function sanitizeUpdateUserRequest(
  request: UpdateAdminUserRequest,
): UpdateAdminUserRequest {
  return {
    ...request,
    avatarMediaId: isUuid(request.avatarMediaId) ? request.avatarMediaId : null,
    roleIds: normalizeRoleIds(request.roleIds),
  };
}

function normalizeRoleIds(roleIds?: string[] | null) {
  const validRoleIds = roleIds?.filter(isUuid) ?? [];

  return validRoleIds.length ? validRoleIds : undefined;
}

function normalizeRoleOption(role: RawAdminRoleOption): AdminRoleOption | null {
  const id = role.id ?? role.roleId ?? role.Id ?? null;
  const name = role.name ?? role.roleName ?? role.Name ?? null;

  if (!isUuid(id) || !name) {
    return null;
  }

  return {
    description: role.description ?? role.Description ?? null,
    id,
    name,
  };
}

function isUuid(value?: string | null): value is string {
  return Boolean(
    value &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    ),
  );
}

function getValidationErrorMessage(
  error: {
    fieldErrors: Record<string, string[] | undefined>;
  },
  locale?: AppLocale,
) {
  const messages = Object.entries(error.fieldErrors).flatMap(
    ([fieldName, fieldErrors]) =>
      (fieldErrors ?? []).map((message) => `${fieldName}: ${message}`),
  );

  return (
    messages[0] ??
    pickLocaleText(
      "Vui lòng kiểm tra lại thông tin user.",
      "Please check the user information.",
      locale,
    )
  );
}
