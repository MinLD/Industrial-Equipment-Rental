"use client";

import { LockKeyhole, UnlockKeyhole } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/utils/cn";
import type { ApiResult } from "@/services/api-error";

import type { UserPendingAction } from "./users-management-types";

type UserActionDialogProps = {
  action: UserPendingAction;
  lockUser: (id: string) => Promise<ApiResult<void>>;
  onOpenChange: (open: boolean) => void;
  unlockUser: (id: string) => Promise<ApiResult<void>>;
};

export function UserActionDialog({
  action,
  lockUser,
  onOpenChange,
  unlockUser,
}: UserActionDialogProps) {
  const t = useTranslations("admin");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isLock = action?.action === "lock";
  const isUnlock = action?.action === "unlock";
  const title = isLock
    ? t("users.actionDialog.lockTitle")
    : t("users.actionDialog.unlockTitle");
  const description = isLock
    ? t("users.actionDialog.lockDesc")
    : t("users.actionDialog.unlockDesc");
  const confirmLabel = isLock
    ? t("users.lockButton")
    : isUnlock
      ? t("users.unlockButton")
      : t("users.deleteButton");

  async function handleConfirm() {
    if (!action) {
      return;
    }

    setIsSubmitting(true);

    try {
      const result = action.action === "lock"
        ? await lockUser(action.user.id)
        : await unlockUser(action.user.id);
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }

      toast.success(t("common.actionSuccess"));
      action.refresh();
      onOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("common.actionError"),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={Boolean(action)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[490px] p-0" showCloseButton={false}>
        {action ? (
          <div className="grid grid-cols-[32px_1fr] gap-4 p-8">
            <div
              className={cn(
                "mt-1 flex size-8 items-center justify-center rounded-full",
                isUnlock
                  ? "bg-green-50 text-green-600"
                  : "bg-orange-50 text-primary",
              )}
            >
              {isUnlock ? (
                <UnlockKeyhole className="size-5" />
              ) : (
                <LockKeyhole className="size-5" />
              )}
            </div>
            <div>
              <DialogHeader>
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription className="max-w-[340px] leading-6">
                  {description}
                </DialogDescription>
              </DialogHeader>

              <DialogFooter className="mt-24">
                <Button
                  disabled={isSubmitting}
                  onClick={() => onOpenChange(false)}
                  type="button"
                  variant="secondary"
                >
                  {t("common.cancel")}
                </Button>
                <Button
                  className={cn(
                    isUnlock
                      ? "bg-green-600 text-white hover:bg-green-700"
                      : "bg-red-100 text-red-600 hover:bg-red-200",
                  )}
                  onClick={() => {
                    void handleConfirm();
                  }}
                  disabled={isSubmitting}
                  type="button"
                >
                  {isSubmitting ? t("common.processing") : confirmLabel}
                </Button>
              </DialogFooter>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
