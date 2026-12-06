"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { AppLocale } from "@/i18n/locales";
import { confirmAdminRefund } from "@/services/admin-refunds-service";
import type { AdminRefundQueueItemResponse } from "@/types/rental-returns";
import { formatEquipmentListingRate } from "@/utils/inventory";

type ConfirmRefundDialogProps = {
  item: AdminRefundQueueItemResponse | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
};

export function ConfirmRefundDialog({
  item,
  open,
  onOpenChange,
  onSuccess,
}: ConfirmRefundDialogProps) {
  const t = useTranslations("admin");
  const locale = useLocale() as AppLocale;
  const [bankTransactionRef, setBankTransactionRef] = useState("");
  const [note, setNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!item) return null;

  const refundAccount = item.refundAccount as {
    bankCode?: string;
    accountNumber?: string;
    maskedAccountNumber?: string;
    accountHolderName?: string;
  };

  const handleClose = () => {
    if (isSubmitting) return;
    setBankTransactionRef("");
    setNote("");
    setErrorMessage(null);
    onOpenChange(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ref = bankTransactionRef.trim();
    if (!ref) {
      setErrorMessage(t("refunds.confirmDialog.errorEmptyRef"));
      return;
    }
    if (ref.length > 64) {
      setErrorMessage(t("refunds.confirmDialog.errorMaxRef"));
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const result = await confirmAdminRefund(item.rentalItemId, {
        bankTransactionRef: ref,
        note: note.trim() || null,
      });

      if (result.success) {
        toast.success(t("refunds.confirmDialog.toastSuccess"));
        handleClose();
        onSuccess();
      } else {
        setErrorMessage(
          result.error.message || t("refunds.confirmDialog.errorFailed"),
        );
      }
    } catch {
      setErrorMessage(t("refunds.confirmDialog.errorGeneric"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="detail-view sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="text-sm">{t("refunds.confirmDialog.title")}</DialogTitle>
          <DialogDescription>
            {t("refunds.confirmDialog.description")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-lg border border-border bg-muted/40 p-3.5 text-sm space-y-2">
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {t("refunds.confirmDialog.orderCode")}
              </span>
              <span className="font-semibold">{item.orderCode || item.orderId}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {t("refunds.confirmDialog.equipment")}
              </span>
              <span className="font-medium text-right">
                {item.equipmentName || t("common.rentalEquipmentFallback")}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {t("refunds.confirmDialog.renter")}
              </span>
              <span className="font-medium">{item.renterName} ({item.renterPhone})</span>
            </div>
            <div className="flex justify-between border-t border-border pt-2 text-sm font-bold text-primary">
              <span>{t("refunds.confirmDialog.refundAmount")}</span>
              <span className="text-base">{formatEquipmentListingRate(item.refundAmount, "VND", locale)}</span>
            </div>
          </div>

          <div className="rounded-lg border border-border p-3.5 text-sm space-y-1.5">
            <h4 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-1">
              {t("refunds.confirmDialog.bankSection")}
            </h4>
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {t("refunds.confirmDialog.bankName")}
              </span>
              <span className="font-semibold">{refundAccount?.bankCode || "—"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {t("refunds.confirmDialog.accountNumber")}
              </span>
              <span className="font-semibold">
                {refundAccount?.accountNumber || refundAccount?.maskedAccountNumber || "—"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {t("refunds.confirmDialog.accountHolder")}
              </span>
              <span className="font-semibold uppercase">{refundAccount?.accountHolderName || "—"}</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="bankTransactionRef" className="text-sm font-medium">
              {t("refunds.confirmDialog.bankRefLabel")}{" "}
              <span className="text-destructive">*</span>
            </label>
            <Input
              id="bankTransactionRef"
              placeholder={t("refunds.confirmDialog.bankRefPlaceholder")}
              value={bankTransactionRef}
              onChange={(e) => setBankTransactionRef(e.target.value)}
              disabled={isSubmitting}
              maxLength={64}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="note" className="text-sm font-medium">
              {t("refunds.confirmDialog.noteLabel")}
            </label>
            <Textarea
              id="note"
              placeholder={t("refunds.confirmDialog.notePlaceholder")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={isSubmitting}
              maxLength={500}
              rows={2}
            />
          </div>

          {errorMessage && (
            <p className="text-sm font-medium text-destructive">{errorMessage}</p>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="secondary"
              onClick={handleClose}
              disabled={isSubmitting}
            >
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? t("common.processing")
                : t("refunds.confirmDialog.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
