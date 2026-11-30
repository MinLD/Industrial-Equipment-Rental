"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  LockKeyhole,
  UnlockKeyhole,
  XCircle,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";

import { DataTable } from "@/components/data-table";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { useAdminOrganizationsController } from "@/hooks/use-admin-organizations-controller";
import type { ApiResult } from "@/services/api-error";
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
import { ORGANIZATION_STATUS } from "@/types/organization";

import { OrganizationDetailDrawer } from "./organization-detail-drawer";
import { OrganizationReasonDialog } from "./organization-reason-dialog";
import { OrganizationStatusActions } from "./organization-status-actions";
import { getOrganizationColumns } from "./organizations-table-columns";

type OrganizationsManagementTableProps = {
  activateOrganization: (
    id: string,
  ) => Promise<ApiResult<AdminOrganizationDetail>>;
  approveOrganization: (
    id: string,
  ) => Promise<ApiResult<AdminOrganizationDetail>>;
  fetchOrganizations: (
    params: DataTableFetchParams<AdminOrganizationsFilters>,
  ) => Promise<ApiResult<DataTableFetchResult<AdminOrganizationSummary>>>;
  fetchOrganizationDetail: (
    id: string,
  ) => Promise<ApiResult<AdminOrganizationDetail>>;
  fetchOrganizationHistory: (
    id: string,
    params: { page?: number; pageSize?: number; search?: string },
  ) => Promise<ApiResult<AdminOrganizationHistoryResult>>;
  rejectOrganization: (
    id: string,
    reason: string,
  ) => Promise<ApiResult<AdminOrganizationDetail>>;
  suspendOrganization: (
    id: string,
    reason: string,
  ) => Promise<ApiResult<AdminOrganizationDetail>>;
};

export function OrganizationsManagementTable({
  activateOrganization,
  approveOrganization,
  fetchOrganizations,
  fetchOrganizationDetail,
  fetchOrganizationHistory,
  rejectOrganization,
  suspendOrganization,
}: OrganizationsManagementTableProps) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const controller = useAdminOrganizationsController(fetchOrganizationDetail);
  const listRefreshRef = useRef<(() => void) | null>(null);
  const [approveTarget, setApproveTarget] = useState<
    AdminOrganizationDetail | AdminOrganizationSummary | null
  >(null);
  const [rejectTarget, setRejectTarget] = useState<
    AdminOrganizationDetail | AdminOrganizationSummary | null
  >(null);
  const [suspendTarget, setSuspendTarget] = useState<
    AdminOrganizationDetail | AdminOrganizationSummary | null
  >(null);
  const [activateTarget, setActivateTarget] = useState<
    AdminOrganizationDetail | AdminOrganizationSummary | null
  >(null);
  const [isActivating, setIsActivating] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [isSuspending, setIsSuspending] = useState(false);

  const columns = useMemo(() => getOrganizationColumns(t, locale), [t, locale]);
  const statusOptions = useMemo(
    () => [
      { label: t("organizations.statuses.pending"), value: ORGANIZATION_STATUS.pending },
      { label: t("organizations.statuses.active"), value: ORGANIZATION_STATUS.active },
      { label: t("organizations.statuses.rejected"), value: ORGANIZATION_STATUS.rejected },
      { label: t("organizations.statuses.suspended"), value: ORGANIZATION_STATUS.suspended },
    ],
    [t],
  );

  async function handleApproveConfirm() {
    if (!approveTarget) {
      return;
    }

    setIsApproving(true);

    try {
      const approvedOrganization = await approveOrganization(approveTarget.id);

      if (!approvedOrganization.success) {
        toast.error(approvedOrganization.error.message);
        return;
      }

      toast.success(t("organizations.toasts.approved"));
      controller.handleOrganizationUpdated(approvedOrganization.data);
      listRefreshRef.current?.();
      setApproveTarget(null);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("organizations.toasts.approveError"),
      );
    } finally {
      setIsApproving(false);
    }
  }

  async function handleRejectSubmit(reason: string) {
    if (!rejectTarget) {
      return;
    }

    setIsRejecting(true);

    try {
      const rejectedOrganization = await rejectOrganization(
        rejectTarget.id,
        reason,
      );

      if (!rejectedOrganization.success) {
        toast.error(rejectedOrganization.error.message);
        return;
      }

      toast.success(t("organizations.toasts.rejected"));
      controller.handleOrganizationUpdated(rejectedOrganization.data);
      listRefreshRef.current?.();
      setRejectTarget(null);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("organizations.toasts.rejectError"),
      );
    } finally {
      setIsRejecting(false);
    }
  }

  async function handleSuspendSubmit(reason: string) {
    if (!suspendTarget) {
      return;
    }

    setIsSuspending(true);

    try {
      const suspendedOrganization = await suspendOrganization(
        suspendTarget.id,
        reason,
      );

      if (!suspendedOrganization.success) {
        toast.error(suspendedOrganization.error.message);
        return;
      }

      toast.success(t("organizations.toasts.suspended"));
      controller.handleOrganizationUpdated(suspendedOrganization.data);
      listRefreshRef.current?.();
      setSuspendTarget(null);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("organizations.toasts.suspendError"),
      );
    } finally {
      setIsSuspending(false);
    }
  }

  async function handleActivateConfirm() {
    if (!activateTarget) {
      return;
    }

    setIsActivating(true);

    try {
      const activatedOrganization = await activateOrganization(
        activateTarget.id,
      );

      if (!activatedOrganization.success) {
        toast.error(activatedOrganization.error.message);
        return;
      }

      toast.success(t("organizations.toasts.activated"));
      controller.handleOrganizationUpdated(activatedOrganization.data);
      listRefreshRef.current?.();
      setActivateTarget(null);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("organizations.toasts.activateError"),
      );
    } finally {
      setIsActivating(false);
    }
  }

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden">
      <DataTable<AdminOrganizationSummary, AdminOrganizationsFilters>
        bodyClassName="min-h-[260px]"
        className="h-full"
        columns={columns}
        description={t("organizations.description")}
        emptyState={t("organizations.emptyState")}
        fetchData={fetchOrganizations}
        getRowId={(organization) => organization.id}
        initialPageSize={20}
        onRowDoubleClick={(organization) => {
          void controller.handleViewOrganization(organization);
        }}
        pageSizeOptions={[10, 20, 50, 100]}
        renderFilters={({ filters, refresh, setFilters }) => (
          <>
            <DataTableRefreshBridge
              onRefreshReady={(nextRefresh) => {
                listRefreshRef.current = nextRefresh;
              }}
              refresh={refresh}
            />
            <select
              aria-label={t("organizations.filterStatusAria")}
              className="h-10 w-full cursor-pointer rounded border border-input bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary sm:w-48"
              onChange={(event) => {
                const option = statusOptions.find(
                  (item) => String(item.value) === event.target.value,
                );
                setFilters({ status: option?.value });
              }}
              value={filters.status === undefined ? "" : String(filters.status)}
            >
              <option value="">{t("common.allStatuses")}</option>
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </>
        )}
        renderRowActions={(organization, { refresh }) => (
          <div className="flex justify-end gap-1">
            <Button
              aria-label={t("organizations.viewDetailAria")}
              onClick={() => {
                void controller.handleViewOrganization(organization);
              }}
              size="sm"
              title={t("organizations.viewDetailAria")}
              type="button"
              variant="default"
            >
              {t("common.details")}
            </Button>
            <OrganizationStatusActions
              isActivating={
                isActivating && activateTarget?.id === organization.id
              }
              isApproving={isApproving && approveTarget?.id === organization.id}
              isRejecting={isRejecting && rejectTarget?.id === organization.id}
              isSuspending={
                isSuspending && suspendTarget?.id === organization.id
              }
              onActivate={() => {
                listRefreshRef.current = refresh;
                setActivateTarget(organization);
              }}
              onApprove={() => {
                listRefreshRef.current = refresh;
                setApproveTarget(organization);
              }}
              onReject={() => {
                listRefreshRef.current = refresh;
                setRejectTarget(organization);
              }}
              onSuspend={() => {
                listRefreshRef.current = refresh;
                setSuspendTarget(organization);
              }}
              status={organization.status}
            />
          </div>
        )}
        searchMaxLength={200}
        searchPlaceholder={t("organizations.searchPlaceholder")}
        showCsvExport={false}
        title={t("organizations.title")}
      />

      <OrganizationDetailDrawer
        error={controller.detailError}
        isActivating={
          isActivating &&
          activateTarget?.id === controller.detailOrganization?.id
        }
        isApproving={
          isApproving && approveTarget?.id === controller.detailOrganization?.id
        }
        isLoading={controller.isLoadingDetail}
        isRejecting={
          isRejecting && rejectTarget?.id === controller.detailOrganization?.id
        }
        isSuspending={
          isSuspending &&
          suspendTarget?.id === controller.detailOrganization?.id
        }
        fetchHistory={fetchOrganizationHistory}
        onActivate={setActivateTarget}
        onApprove={setApproveTarget}
        onOpenChange={(open) => {
          if (!open) controller.closeDetail();
        }}
        onRefresh={controller.refreshDetail}
        onReject={setRejectTarget}
        onSuspend={setSuspendTarget}
        open={Boolean(controller.selectedOrganization)}
        organization={controller.detailOrganization}
        selectedName={controller.selectedOrganization?.name}
      />

      <ConfirmDialog
        confirmLabel={t("organizations.dialogs.approveConfirm")}
        description={
          approveTarget?.name
            ? t("organizations.dialogs.approveDesc", { name: approveTarget.name })
            : t("organizations.dialogs.approveDescFallback")
        }
        icon={<CheckCircle2 className="size-5 text-green-600" />}
        isSubmitting={isApproving}
        onConfirm={() => {
          void handleApproveConfirm();
        }}
        onOpenChange={(open) => {
          if (!open) setApproveTarget(null);
        }}
        open={Boolean(approveTarget)}
        submittingLabel={t("organizations.statusActions.approving")}
        title={t("organizations.dialogs.approveTitle")}
      />

      <OrganizationReasonDialog
        confirmClassName="bg-red-100 text-red-600 hover:bg-red-200 focus-visible:outline-red-500"
        confirmLabel={t("organizations.dialogs.rejectConfirm")}
        description={
          rejectTarget?.name
            ? t("organizations.dialogs.rejectDesc", { name: rejectTarget.name })
            : t("organizations.dialogs.rejectDescFallback")
        }
        fieldLabel={t("organizations.dialogs.rejectFieldLabel")}
        icon={
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
            <XCircle className="size-5" />
          </span>
        }
        isSubmitting={isRejecting}
        onOpenChange={(open) => {
          if (!open) setRejectTarget(null);
        }}
        onSubmit={(reason) => {
          void handleRejectSubmit(reason);
        }}
        open={Boolean(rejectTarget)}
        placeholder={t("organizations.dialogs.rejectPlaceholder")}
        submittingLabel={t("organizations.statusActions.rejecting")}
        title={t("organizations.dialogs.rejectTitle")}
      />

      <OrganizationReasonDialog
        confirmClassName="bg-red-100 text-red-600 hover:bg-red-200 focus-visible:outline-red-500"
        confirmLabel={t("organizations.dialogs.suspendConfirm")}
        description={
          suspendTarget?.name
            ? t("organizations.dialogs.suspendDesc", { name: suspendTarget.name })
            : t("organizations.dialogs.suspendDescFallback")
        }
        fieldLabel={t("organizations.dialogs.suspendFieldLabel")}
        icon={
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
            <LockKeyhole className="size-5" />
          </span>
        }
        isSubmitting={isSuspending}
        onOpenChange={(open) => {
          if (!open) setSuspendTarget(null);
        }}
        onSubmit={(reason) => {
          void handleSuspendSubmit(reason);
        }}
        open={Boolean(suspendTarget)}
        placeholder={t("organizations.dialogs.suspendPlaceholder")}
        submittingLabel={t("organizations.statusActions.suspending")}
        title={t("organizations.dialogs.suspendTitle")}
      />

      <ConfirmDialog
        confirmLabel={t("organizations.dialogs.activateConfirm")}
        description={
          activateTarget?.name
            ? t("organizations.dialogs.activateDesc", { name: activateTarget.name })
            : t("organizations.dialogs.activateDescFallback")
        }
        icon={<UnlockKeyhole className="size-5 text-green-600" />}
        isSubmitting={isActivating}
        onConfirm={() => {
          void handleActivateConfirm();
        }}
        onOpenChange={(open) => {
          if (!open) setActivateTarget(null);
        }}
        open={Boolean(activateTarget)}
        submittingLabel={t("organizations.statusActions.activating")}
        title={t("organizations.dialogs.activateTitle")}
      />
    </div>
  );
}

function DataTableRefreshBridge({
  onRefreshReady,
  refresh,
}: {
  onRefreshReady: (refresh: () => void) => void;
  refresh: () => void;
}) {
  useEffect(() => {
    onRefreshReady(refresh);
  }, [onRefreshReady, refresh]);

  return null;
}
