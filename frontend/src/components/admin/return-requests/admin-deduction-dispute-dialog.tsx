"use client";

import { useCallback, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AlertCircle, CheckCircle2, DollarSign, ImagePlus, Loader2, ShieldAlert } from "lucide-react";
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
import { useApiResource } from "@/hooks/use-api-resource";
import type { AppLocale } from "@/i18n/locales";
import {
  getRentalDeductionDispute,
  resolveRentalDeductionDispute,
} from "@/services/rental-deductions-service";
import { formatEquipmentListingRate } from "@/utils/inventory";
import { formatUnitCondition } from "@/utils/rental-returns";

type AdminDeductionDisputeDialogProps = {
  itemId: string;
  orderCode?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
};

export function AdminDeductionDisputeDialog({
  itemId,
  orderCode,
  open,
  onOpenChange,
  onSuccess,
}: AdminDeductionDisputeDialogProps) {
  const t = useTranslations("admin");
  const locale = useLocale() as AppLocale;
  const fetchDispute = useCallback(
    () => getRentalDeductionDispute(itemId),
    [itemId],
  );
  const { data: dispute, isLoading } = useApiResource(
    fetchDispute,
    open && Boolean(itemId),
  );

  const [customAmountStr, setCustomAmountStr] = useState<string | null>(null);
  const [decisionNote, setDecisionNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const finalAmountStr =
    customAmountStr ??
    (dispute?.totalProposedAmount != null
      ? String(dispute.totalProposedAmount)
      : "");

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!dispute) return;

    const amount = Number(finalAmountStr.replace(/[^0-9]/g, ""));
    if (Number.isNaN(amount) || amount < 0) {
      toast.error(t("returnRequests.deductionDisputeDialog.errorInvalidAmount"));
      return;
    }

    if (amount > dispute.depositAmount) {
      toast.error(
        t("returnRequests.deductionDisputeDialog.errorExceedDeposit", {
          amount: formatEquipmentListingRate(
            dispute.depositAmount,
            "VND",
            locale,
          ),
        }),
      );
      return;
    }

    if (!decisionNote.trim()) {
      toast.error(t("returnRequests.deductionDisputeDialog.errorNoNote"));
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await resolveRentalDeductionDispute(itemId, {
        finalDeductionAmount: amount,
        decisionNote: decisionNote.trim(),
      });

      if (!result.success) {
        toast.error(
          result.error.message ||
            t("returnRequests.deductionDisputeDialog.errorFailed"),
        );
        return;
      }

      toast.success(
        t("returnRequests.deductionDisputeDialog.toastSuccess", {
          amount: formatEquipmentListingRate(amount, "VND", locale),
        }),
      );

      onOpenChange(false);
      onSuccess?.();
    } catch {
      toast.error(t("returnRequests.deductionDisputeDialog.errorGeneric"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="detail-view max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <div className="flex items-center gap-2 text-primary">
            <ShieldAlert className="size-5 shrink-0" />
            <DialogTitle className="text-sm">
              {t("returnRequests.deductionDisputeDialog.title")}
            </DialogTitle>
          </div>
          <DialogDescription>
            {orderCode
              ? t("returnRequests.deductionDisputeDialog.descriptionWithOrder", {
                  orderCode,
                })
              : t("returnRequests.deductionDisputeDialog.description")}
          </DialogDescription>
        </DialogHeader>

        {isLoading && !dispute ? (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <Loader2 className="size-8 animate-spin text-primary" />
            <span className="mt-2 text-sm">
              {t("returnRequests.deductionDisputeDialog.loading")}
            </span>
          </div>
        ) : !dispute ? (
          <div className="py-6 text-center text-sm text-muted-foreground">
            {t("returnRequests.deductionDisputeDialog.notFound")}
          </div>
        ) : (
          <form className="space-y-4 py-2" onSubmit={handleSubmit}>
            {/* Overview numbers */}
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3 text-sm">
              <div className="space-y-1">
                <span className="text-muted-foreground">
                  {t("returnRequests.deductionDisputeDialog.totalDeposit")}
                </span>
                <p className="text-base font-bold text-foreground">
                  {formatEquipmentListingRate(
                    dispute.depositAmount,
                    "VND",
                    locale,
                  )}
                </p>
              </div>
              <div className="space-y-1">
                <span className="text-muted-foreground">
                  {t("returnRequests.deductionDisputeDialog.supplierProposed")}
                </span>
                <p className="text-base font-bold text-amber-700">
                  {formatEquipmentListingRate(
                    dispute.totalProposedAmount,
                    "VND",
                    locale,
                  )}
                </p>
              </div>
            </div>

            {/* Side-by-side arguments */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              {/* Supplier side */}
              <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50/50 p-3 text-amber-950">
                <h4 className="font-bold text-amber-900 flex items-center gap-1.5">
                  <ShieldAlert className="size-3.5 text-amber-600" />
                  {t("returnRequests.deductionDisputeDialog.supplierSection")}
                </h4>
                <p className="whitespace-pre-wrap">
                  <strong>
                    {t("returnRequests.deductionDisputeDialog.damageDescLabel")}
                  </strong>{" "}
                  {dispute.damageDescription ||
                    t("returnRequests.deductionDisputeDialog.noDamageDesc")}
                </p>
              </div>

              {/* Renter side */}
              <div className="space-y-2 rounded-md border border-blue-200 bg-blue-50/50 p-3 text-blue-950">
                <h4 className="font-bold text-blue-900 flex items-center gap-1.5">
                  <AlertCircle className="size-3.5 text-blue-600" />
                  {t("returnRequests.deductionDisputeDialog.renterSection")}
                </h4>
                <p className="whitespace-pre-wrap">
                  <strong>
                    {t(
                      "returnRequests.deductionDisputeDialog.disputeReasonLabel",
                    )}
                  </strong>{" "}
                  {dispute.disputeReason ||
                    t("returnRequests.deductionDisputeDialog.noDisputeReason")}
                </p>
              </div>
            </div>

            {/* Evidence photos */}
            {dispute.disputeMediaIds && dispute.disputeMediaIds.length > 0 && (
              <div className="space-y-2 rounded-md border border-border p-3 text-sm">
                <span className="font-semibold flex items-center gap-1.5">
                  <ImagePlus className="size-4 text-primary" />
                  {t("returnRequests.deductionDisputeDialog.evidencePhotos", {
                    count: dispute.disputeMediaIds.length,
                  })}
                </span>
                <div className="flex flex-wrap gap-2">
                  {dispute.disputeMediaIds.map((mediaId, idx) => (
                    <a
                      className="relative size-16 overflow-hidden rounded border border-border bg-muted hover:opacity-80"
                      href={`/api/v1/media/${encodeURIComponent(mediaId)}/content`}
                      key={mediaId}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        alt={t(
                          "returnRequests.deductionDisputeDialog.evidencePhotoAlt",
                          { index: idx + 1 },
                        )}
                        className="size-full object-cover"
                        src={`/api/v1/media/${encodeURIComponent(mediaId)}/content`}
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Units condition comparison */}
            {dispute.units && dispute.units.length > 0 && (
              <div className="space-y-2 rounded-md border border-border p-3 text-sm">
                <span className="font-semibold">
                  {t(
                    "returnRequests.deductionDisputeDialog.unitsConditionTitle",
                  )}
                </span>
                <div className="space-y-2">
                  {dispute.units.map((unit, idx) => (
                    <div className="rounded bg-muted/40 p-2 border border-border text-sm space-y-1" key={unit.assignmentId}>
                      <div className="flex justify-between font-semibold">
                        <span>
                          {t("returnRequests.deductionDisputeDialog.unitLabel", {
                            index: idx + 1,
                            id: unit.assignmentId.slice(-8),
                          })}
                        </span>
                        <span className={unit.isAffected ? "text-rose-700 font-bold" : "text-emerald-700"}>
                          {unit.isAffected
                            ? t("returnRequests.deductionDisputeDialog.affected")
                            : t("returnRequests.deductionDisputeDialog.normal")}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-muted-foreground">
                        <div>
                          <strong>
                            {t(
                              "returnRequests.deductionDisputeDialog.handoverLabel",
                            )}
                          </strong>{" "}
                          {formatUnitCondition(unit.handoverCondition, locale)}{" "}
                          {unit.handoverNote && `(${unit.handoverNote})`}
                        </div>
                        <div>
                          <strong>
                            {t(
                              "returnRequests.deductionDisputeDialog.returnLabel",
                            )}
                          </strong>{" "}
                          {formatUnitCondition(unit.returnCondition, locale)}{" "}
                          {unit.returnNote && `(${unit.returnNote})`}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Decision resolution inputs */}
            <div className="space-y-3 pt-2 border-t border-border">
              <h4 className="font-bold text-sm text-foreground">
                {t("returnRequests.deductionDisputeDialog.adminDecisionTitle")}
              </h4>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold" htmlFor="admin-final-deduction-amount">
                  {t("returnRequests.deductionDisputeDialog.finalAmountLabel")}{" "}
                  <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Input
                    className="pl-8"
                    id="admin-final-deduction-amount"
                    max={dispute.depositAmount}
                    min={0}
                    onChange={(e) => setCustomAmountStr(e.target.value)}
                    placeholder="0"
                    required
                    type="number"
                    value={finalAmountStr}
                  />
                  <DollarSign className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                </div>
                <p className="text-sm text-muted-foreground">
                  {t("returnRequests.deductionDisputeDialog.maxDeductionHint", {
                    amount: formatEquipmentListingRate(
                      dispute.depositAmount,
                      "VND",
                      locale,
                    ),
                  })}
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold" htmlFor="admin-dispute-decision-note">
                  {t("returnRequests.deductionDisputeDialog.decisionNoteLabel")}{" "}
                  <span className="text-red-500">*</span>
                </label>
                <Textarea
                  id="admin-dispute-decision-note"
                  maxLength={2000}
                  onChange={(e) => setDecisionNote(e.target.value)}
                  placeholder={t(
                    "returnRequests.deductionDisputeDialog.decisionNotePlaceholder",
                  )}
                  required
                  rows={3}
                  value={decisionNote}
                />
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button
                disabled={isSubmitting}
                onClick={() => onOpenChange(false)}
                type="button"
                variant="secondary"
              >
                {t("common.cancel")}
              </Button>
              <Button
                className="bg-primary text-primary-foreground hover:bg-primary-hover"
                disabled={isSubmitting || !decisionNote.trim() || !finalAmountStr}
                type="submit"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    {t("returnRequests.deductionDisputeDialog.submitting")}
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="mr-1.5 size-4" />
                    {t("returnRequests.deductionDisputeDialog.submit")}
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
