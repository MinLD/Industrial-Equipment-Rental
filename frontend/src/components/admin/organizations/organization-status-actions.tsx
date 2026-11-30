"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ORGANIZATION_STATUS } from "@/types/organization";

type OrganizationStatusAction = {
  disabled: boolean;
  isLoading: boolean;
  key: string;
  label: string;
  loadingLabel: string;
  onClick?: () => void;
};

export function OrganizationStatusActions({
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
            isLoading: isApproving,
            key: "approve",
            label: t("organizations.statusActions.approve"),
            loadingLabel: t("organizations.statusActions.approving"),
            onClick: onApprove,
          },
          {
            disabled: !onReject || isRejecting,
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
              disabled: !onSuspend || isSuspending,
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
                isLoading: isActivating,
                key: "activate",
                label: t("organizations.statusActions.activate"),
                loadingLabel: t("organizations.statusActions.activating"),
                onClick: onActivate,
              },
            ]
          : [];

  return actions.map(
    ({ disabled, key, label, loadingLabel, isLoading, onClick }) => (
      <Button
        aria-label={label}
        disabled={disabled}
        key={key}
        onClick={onClick}
        size="sm"
        title={label}
        type="button"
        variant="default"
      >
        {isLoading ? loadingLabel : label}
      </Button>
    ),
  );
}
