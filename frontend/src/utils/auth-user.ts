import type { AuthUser } from "@/types/auth";
import type { AppLocale } from "../i18n/locales.ts";
import { pickLocaleText } from "../i18n/pure.ts";

export function getAuthUserDisplayName(
  user?: AuthUser | null,
  locale?: AppLocale | string | null,
) {
  return (
    user?.fullName?.trim() ||
    user?.email?.trim() ||
    pickLocaleText("Người dùng", "User", locale)
  );
}

export function getAuthUserRoleLabel(
  user?: AuthUser | null,
  locale?: AppLocale | string | null,
) {
  const roles = user?.roles?.map((r) => r.trim().toLowerCase()) ?? [];
  const primaryOrganization = user?.organizations?.[0];

  if (roles.some((r) => ["adm", "admin", "administrator"].includes(r))) {
    return pickLocaleText("Quản trị viên", "Administrator", locale);
  }

  if (
    roles.some(isOwnerRole) ||
    (primaryOrganization?.roleName &&
      isOwnerRole(primaryOrganization.roleName))
  ) {
    return pickLocaleText("Chủ thiết bị", "Equipment Owner", locale);
  }

  if (roles.includes("customer")) {
    return pickLocaleText("Khách hàng", "Customer", locale);
  }

  return (
    user?.roles?.[0] ??
    primaryOrganization?.roleName ??
    pickLocaleText("Tài khoản", "Account", locale)
  );
}

export function getAuthUserIdentityNumber(user?: AuthUser | null) {
  return user?.maskedCitizenId ?? "";
}

export function isOwnerRole(role?: string | null): boolean {
  if (!role) {
    return false;
  }

  const normalized = role.trim().toLowerCase();
  return (
    normalized === "own" ||
    normalized === "owner" ||
    normalized === "supplier" ||
    normalized === "sup"
  );
}

export function isOwnerUser(user?: {
  globalRoles?: string[] | null;
  role?: string | null;
  roles?: string[] | null;
} | null): boolean {
  if (!user) {
    return false;
  }

  const roles = [
    ...(user.roles ?? []),
    ...(user.globalRoles ?? []),
    ...(user.role ? user.role.split(",").map((r) => r.trim()) : []),
  ];

  return roles.some(isOwnerRole);
}
