"use client";

import { useState } from "react";
import { UserCreateDrawer } from "@/components/admin/users/user-create-drawer";
import { Button } from "@/components/ui/button";
import { useAdminUsersController } from "@/hooks/use-admin-users-controller";
import { authApiClientJson } from "@/services/api-client";
import type { ApiResult } from "@/services/api-error";
import type { AdminRoleOption, CreateAdminUserRequest } from "@/types/admin-users";

function fetchRoles() {
  return authApiClientJson<ApiResult<AdminRoleOption[]>>("/api/mock/admin-users/roles");
}

function createUser(request: CreateAdminUserRequest) {
  return authApiClientJson<ApiResult<string>>("/api/mock/admin-users/create", {
    method: "POST",
    json: request,
  });
}

async function unusedAction() {
  return {
    success: false as const,
    error: { status: 501, message: "Unused test action", fieldErrors: {} },
  };
}

export function TestAdminUsersHarnessClient() {
  const [refreshCount, setRefreshCount] = useState(0);
  const controller = useAdminUsersController({
    createUser,
    fetchUserDetail: unusedAction,
    updateUser: unusedAction,
  });

  return (
    <div className="p-6">
      <Button onClick={() => controller.handleOpenCreateUser(() => setRefreshCount((count) => count + 1))}>
        Thêm người dùng
      </Button>
      <p data-testid="users-refresh-count">{refreshCount}</p>
      <UserCreateDrawer
        fetchRoles={fetchRoles}
        isSubmitting={controller.isCreatingUser}
        onOpenChange={controller.setIsCreateDrawerOpen}
        onSubmit={controller.handleCreateUser}
        open={controller.isCreateDrawerOpen}
      />
    </div>
  );
}
