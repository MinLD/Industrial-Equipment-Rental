"use client";

import { useId, useState } from "react";
import { Flag, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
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
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/services/api-error";
import { reportReview } from "@/services/review-service";

const REPORT_REASON_KEYS = [
  "spam",
  "abusive",
  "false",
  "irrelevant",
  "other",
] as const;

type ReportReasonKey = (typeof REPORT_REASON_KEYS)[number];

type ReviewReportDialogProps = {
  reviewId: string;
  authorName?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
};

export function ReviewReportDialog({
  reviewId,
  authorName,
  open,
  onOpenChange,
  onSuccess,
}: ReviewReportDialogProps) {
  const t = useTranslations("reviews");
  const baseId = useId();
  const detailInputId = `${baseId}-detail`;
  const detailHintId = `${baseId}-detail-hint`;

  const [selectedReasonKey, setSelectedReasonKey] = useState<ReportReasonKey>(
    REPORT_REASON_KEYS[0],
  );
  const [customNote, setCustomNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isOtherSelected = selectedReasonKey === "other";

  const handleClose = (nextOpen: boolean) => {
    if (isSubmitting) return;
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!reviewId) {
      toast.error(t("reportDialog.missingReviewId"));
      return;
    }

    const trimmedNote = customNote.trim();
    if (isOtherSelected && !trimmedNote) {
      toast.error(t("reportDialog.otherDetailRequired"));
      return;
    }

    const selectedReasonLabel = t(`reportDialog.reasons.${selectedReasonKey}`);
    const finalReason = isOtherSelected
      ? trimmedNote
      : trimmedNote
        ? `${selectedReasonLabel}: ${trimmedNote}`
        : selectedReasonLabel;

    try {
      setIsSubmitting(true);
      await reportReview(reviewId, finalReason);
      toast.success(t("reportDialog.success"));
      setCustomNote("");
      setSelectedReasonKey(REPORT_REASON_KEYS[0]);
      onOpenChange(false);
      onSuccess?.();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          toast.error(t("reportDialog.loginRequired"));
          return;
        }
        if (err.status === 409) {
          toast.error(
            err.details?.detail ||
              err.details?.message ||
              t("reportDialog.conflictError"),
          );
          return;
        }
        toast.error(
          err.details?.detail ||
            err.details?.message ||
            t("reportDialog.submitError"),
        );
        return;
      }
      toast.error(t("reportDialog.genericError"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md p-6 sm:rounded-2xl">
        <DialogHeader className="space-y-1">
          <DialogTitle className="flex items-center gap-2 text-lg font-bold text-foreground">
            <span className="flex size-8 items-center justify-center rounded-full bg-error/10 text-error">
              <Flag className="size-4" aria-hidden="true" />
            </span>
            <span>{t("reportDialog.title")}</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {authorName
              ? t("reportDialog.descriptionWithAuthor", { author: authorName })
              : t("reportDialog.descriptionDefault")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <fieldset className="space-y-2" disabled={isSubmitting}>
            <legend className="text-xs font-semibold text-foreground">
              {t("reportDialog.reasonLegend")} <span className="text-error">*</span>
            </legend>
            <div className="space-y-2 pt-1">
              {REPORT_REASON_KEYS.map((reasonKey, idx) => {
                const optionId = `${baseId}-reason-${idx}`;
                const isChecked = selectedReasonKey === reasonKey;
                const reasonLabel = t(`reportDialog.reasons.${reasonKey}`);
                return (
                  <label
                    key={reasonKey}
                    htmlFor={optionId}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-xs transition-colors ${
                      isChecked
                        ? "border-primary bg-hover-accent font-medium text-foreground"
                        : "border-border bg-background text-muted-foreground hover:border-border/80 hover:text-foreground"
                    }`}
                  >
                    <input
                      id={optionId}
                      type="radio"
                      name={`${baseId}-report-reason`}
                      value={reasonKey}
                      checked={isChecked}
                      onChange={() => setSelectedReasonKey(reasonKey)}
                      className="size-4 accent-primary cursor-pointer"
                    />
                    <span>{reasonLabel}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-1.5">
            <label
              htmlFor={detailInputId}
              className="block text-xs font-semibold text-foreground"
            >
              {t("reportDialog.detailLabel")}{" "}
              {isOtherSelected ? (
                <span className="text-error">*</span>
              ) : (
                <span className="font-normal text-muted-foreground">
                  {t("reportDialog.optional")}
                </span>
              )}
            </label>
            <p id={detailHintId} className="text-[11px] text-muted-foreground">
              {t("reportDialog.detailHint")}
            </p>
            <Textarea
              id={detailInputId}
              aria-describedby={detailHintId}
              required={isOtherSelected}
              disabled={isSubmitting}
              rows={3}
              maxLength={500}
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder={
                isOtherSelected
                  ? t("reportDialog.placeholderOther")
                  : t("reportDialog.placeholderOptional")
              }
              className="resize-none text-xs"
            />
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={() => handleClose(false)}
              className="rounded-lg text-xs"
            >
              {t("reportDialog.cancel")}
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting}
              className="rounded-lg text-xs"
            >
              {isSubmitting ? (
                <>
                  <Loader2
                    className="mr-1.5 size-3.5 animate-spin"
                    aria-hidden="true"
                  />
                  <span>{t("reportDialog.submitting")}</span>
                </>
              ) : (
                t("reportDialog.submit")
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
