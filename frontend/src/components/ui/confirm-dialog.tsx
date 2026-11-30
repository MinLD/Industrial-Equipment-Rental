"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";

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

type ConfirmDialogVariant = "danger" | "primary";

type ConfirmDialogProps = {
  cancelLabel?: string;
  confirmLabel: string;
  description: string;
  icon?: ReactNode;
  isSubmitting?: boolean;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  submittingLabel?: string;
  title: string;
  variant?: ConfirmDialogVariant;
};

export function ConfirmDialog({
  cancelLabel,
  confirmLabel,
  description,
  icon,
  isSubmitting = false,
  onConfirm,
  onOpenChange,
  open,
  submittingLabel,
  title,
  variant = "primary",
}: ConfirmDialogProps) {
  const tActions = useTranslations("common.actions");
  const resolvedCancelLabel = cancelLabel ?? tActions("cancel");
  const resolvedSubmittingLabel = submittingLabel ?? tActions("processing");
  const isDanger = variant === "danger";

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isSubmitting) {
          onOpenChange(nextOpen);
        }
      }}
    >
      <DialogContent className="max-w-[490px] p-0" showCloseButton={false}>
        <div className="p-8">
          <DialogHeader className="space-y-5 text-left">
            <div className="flex items-center gap-3">
              {icon ? (
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-full",
                    isDanger ? "text-red-600" : "text-primary",
                  )}
                >
                  {icon}
                </span>
              ) : null}
              <DialogTitle>{title}</DialogTitle>
            </div>
            <DialogDescription className="leading-6">
              {description}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="mt-16">
            <Button
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
              type="button"
              variant="secondary"
            >
              {resolvedCancelLabel}
            </Button>
            <Button
              className={cn(
                isDanger
                  ? "bg-red-100 text-red-600 hover:bg-red-200 focus-visible:outline-red-500"
                  : undefined,
              )}
              disabled={isSubmitting}
              onClick={onConfirm}
              type="button"
            >
              {isSubmitting ? resolvedSubmittingLabel : confirmLabel}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
