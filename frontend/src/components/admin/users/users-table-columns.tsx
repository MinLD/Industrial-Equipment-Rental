import type { DataTableColumn } from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
import { ClickToCopy } from "@/components/ui/click-to-copy";
import { getIntlLocale, type AppLocale } from "@/i18n/locales";
import type { AdminUserRow, AdminUserStatus } from "@/types/admin-users";

import { formatShortId } from "@/utils/string";

type AdminTranslate = (
  key: string,
  values?: Record<string, string | number>,
) => string;

export function getUserColumns(
  t: AdminTranslate,
  locale: AppLocale,
): DataTableColumn<AdminUserRow>[] {
  return [
    {
      cell: (user) => (
        <div className="flex min-w-0 items-center gap-3">
          <span className="truncate font-semibold text-foreground">
            {user.name}
          </span>
        </div>
      ),
      header: t("users.columns.user"),
      id: "user",
      minWidth: 220,
      width: 240,
    },
    {
      cell: (user) => (
        <ClickToCopy
          className="font-medium text-muted-foreground"
          text={user.email}
        />
      ),
      header: t("users.columns.email"),
      id: "email",
      minWidth: 260,
      width: 300,
    },
    {
      cell: (user) => (
        <ClickToCopy
          className="font-mono font-medium text-muted-foreground"
          display={formatShortId(user.id)}
          text={user.id}
        />
      ),
      header: t("common.id"),
      truncate: true,
      id: "id",
      minWidth: 150,
      width: 160,
    },
    {
      cell: (user) => (
        <span className="block truncate font-medium text-muted-foreground">
          {formatDateTime(user.createdAtUtc, locale)}
        </span>
      ),
      header: t("users.columns.createdAt"),
      id: "createdAt",
      minWidth: 180,
      width: 190,
    },
    {
      cell: (user) => (
        <span className="block truncate font-medium text-muted-foreground">
          {user.globalRoles?.length ? user.globalRoles.join(", ") : "-"}
        </span>
      ),
      header: t("users.columns.roles"),
      id: "roles",
      minWidth: 180,
      width: 220,
    },
    {
      cell: (user) => <UserStatusBadge status={user.status} t={t} />,
      header: t("users.columns.status"),
      id: "status",
      minWidth: 240,
      width: 240,
    },
  ];
}

function UserStatusBadge({
  status,
  t,
}: {
  status: AdminUserStatus;
  t: AdminTranslate;
}) {
  if (status === "active") {
    return <Badge variant="success">{t("users.statuses.active")}</Badge>;
  }

  return <Badge variant="destructive">{t("users.statuses.locked")}</Badge>;
}

function formatDateTime(value: string | undefined, locale: AppLocale) {
  if (!value) {
    return "-";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return new Intl.DateTimeFormat(getIntlLocale(locale), {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}
