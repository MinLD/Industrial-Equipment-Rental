"use client";

import { CircleCheck, CircleX, LockKeyhole, UnlockKeyhole, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { TableAction } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { ORGANIZATION_STATUS } from "@/types/organization";

type OrganizationStatusAction = {
  danger?: boolean;
  disabled: boolean;
  icon: LucideIcon;
  isLoading: boolean;
  key: string;
  label: string;
  loadingLabel: string;
  onClick?: () => void;
};

export function OrganizationStatusActions({
  iconOnly = false,
  isApproving = false,
  isActivating = false,
  isRejecting = false,
  isSuspending = false,
  onActivate,
  onApprove,
  onReject,
  onSuspend,
  status,
}: {
  iconOnly?: boolean;
  isActivating?: boolean;
  isApproving?: boolean;
  isRejecting?: boolean;
  isSuspending?: boolean;
  onActivate?: () => void;
  onApprove?: () => void;
  onReject?: () => void;
  onSuspend?: () => void;
  status: number;
}) {
  const t = useTranslations("admin");
  const actions: OrganizationStatusAction[] =
    status === ORGANIZATION_STATUS.pending
      ? [
          {
            disabled: !onApprove || isApproving,
            icon: CircleCheck,
            isLoading: isApproving,
            key: "approve",
            label: t("organizations.statusActions.approve"),
            loadingLabel: t("organizations.statusActions.approving"),
            onClick: onApprove,
          },
          {
            danger: true,
            disabled: !onReject || isRejecting,
            icon: CircleX,
            isLoading: isRejecting,
            key: "reject",
            label: t("organizations.statusActions.reject"),
            loadingLabel: t("organizations.statusActions.rejecting"),
            onClick: onReject,
          },
        ]
      : status === ORGANIZATION_STATUS.active
        ? [
            {
              danger: true,
              disabled: !onSuspend || isSuspending,
              icon: LockKeyhole,
              isLoading: isSuspending,
              key: "suspend",
              label: t("organizations.statusActions.suspend"),
              loadingLabel: t("organizations.statusActions.suspending"),
              onClick: onSuspend,
            },
          ]
        : status === ORGANIZATION_STATUS.suspended
          ? [
              {
                disabled: !onActivate || isActivating,
                icon: UnlockKeyhole,
                isLoading: isActivating,
                key: "activate",
                label: t("organizations.statusActions.activate"),
                loadingLabel: t("organizations.statusActions.activating"),
                onClick: onActivate,
              },
            ]
          : [];

  return actions.map(
    ({ danger, disabled, icon, key, label, loadingLabel, isLoading, onClick }) => iconOnly ? (
      <TableAction
        danger={danger}
        disabled={disabled}
        icon={icon}
        isLoading={isLoading}
        key={key}
        label={label}
        onClick={onClick}
      />
    ) : (
      <Button
        aria-label={label}
        className={danger ? "border-error/50 text-red-800 hover:border-error hover:bg-error/10 hover:text-red-800" : undefined}
        disabled={disabled}
        key={key}
        onClick={onClick}
        size="sm"
        title={label}
        type="button"
        variant="secondary"
      >
        {isLoading ? loadingLabel : label}
      </Button>
    ),
  );
}
