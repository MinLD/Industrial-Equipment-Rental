"use client";

import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";

import { DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { useAdminUsersController } from "@/hooks/use-admin-users-controller";
import { getIntlLocale, type AppLocale } from "@/i18n/locales";

import { UserActionDialog } from "./user-action-dialog";
import { UserCreateDrawer } from "./user-create-drawer";
import { UserDetailDrawer } from "./user-detail";
import type { UsersManagementTableProps } from "./users-management-types";
import { getUserColumns } from "./users-table-columns";

export function UsersManagementTable({
  createUser,
  fetchRoles,
  fetchUsers,
  fetchUserDetail,
  lockUser,
  unlockUser,
  updateUser,
}: UsersManagementTableProps) {
  const t = useTranslations("admin");
  const locale = useLocale() as AppLocale;
  const columns = useMemo(() => getUserColumns(t, locale), [t, locale]);

  const {
    detailUser,
    handleCreateUser,
    handleOpenCreateUser,
    handleUpdateUser,
    handleViewUser,
    isCreateDrawerOpen,
    isCreatingUser,
    isLoadingDetail,
    isUpdatingUser,
    pendingAction,
    setIsCreateDrawerOpen,
    setDetailUser,
    setPendingAction,
  } = useAdminUsersController({
    createUser,
    fetchUserDetail,
    updateUser,
  });

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden">
      <DataTable
        actionsHeader={t("common.actions")}
        bodyClassName="min-h-[260px]"
        className="h-full"
        columns={columns}
        csvColumns={[
          { header: t("common.id"), value: "id" },
          { header: t("common.name"), value: "name" },
          { header: t("users.columns.email"), value: "email" },
          {
            header: t("users.columns.createdAt"),
            value: (user) => formatDateTime(user.createdAtUtc, locale),
          },
          {
            header: t("users.columns.roles"),
            value: (user) => user.globalRoles?.join(", ") ?? "",
          },
          {
            header: t("users.columns.status"),
            value: (user) =>
              user.status === "active"
                ? t("users.statuses.active")
                : t("users.statuses.locked"),
          },
        ]}
        csvFilename="danh-sach-nguoi-dung.csv"
        description={t("users.description")}
        detailDescription={(user) => user.email}
        detailTitle={(user) => user.name}
        fetchData={fetchUsers}
        getRowId={(user) => user.id}
        initialPageSize={25}
        onRowDoubleClick={handleViewUser}
        renderRowActions={(user, { refresh }) => (
          <div className="flex justify-end gap-1">
            <Button
              aria-label={t("users.viewDetailAria")}
              disabled={isLoadingDetail}
              onClick={() => {
                void handleViewUser(user, refresh);
              }}
              size="sm"
              type="button"
              variant="default"
            >
              {t("common.details")}
            </Button>
            <Button
              aria-label={
                user.status === "active"
                  ? t("users.lockButton")
                  : t("users.unlockButton")
              }
              onClick={() =>
                setPendingAction({
                  action: user.status === "active" ? "lock" : "unlock",
                  refresh,
                  user,
                })
              }
              size="sm"
              type="button"
              variant="default"
            >
              {user.status === "active"
                ? t("users.lockButton")
                : t("users.unlockButton")}
            </Button>
          </div>
        )}
        renderToolbarActions={({ refresh }) => (
          <Button
            disabled={isCreatingUser}
            onClick={() => {
              handleOpenCreateUser(refresh);
            }}
            type="button"
          >
            <Plus className="size-4" />
            {t("users.addButton")}
          </Button>
        )}
        searchPlaceholder={t("users.searchPlaceholder")}
        title={t("users.title")}
      />

      <UserCreateDrawer
        fetchRoles={fetchRoles}
        isSubmitting={isCreatingUser}
        onOpenChange={setIsCreateDrawerOpen}
        onSubmit={handleCreateUser}
        open={isCreateDrawerOpen}
      />
      <UserDetailDrawer
        fetchRoles={fetchRoles}
        isSubmitting={isUpdatingUser}
        onOpenChange={(open) => !open && setDetailUser(null)}
        onSubmit={handleUpdateUser}
        user={detailUser}
      />
      <UserActionDialog
        action={pendingAction}
        lockUser={lockUser}
        onOpenChange={(open) => !open && setPendingAction(null)}
        unlockUser={unlockUser}
      />
    </div>
  );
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
