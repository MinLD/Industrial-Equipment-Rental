"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { AlertCircle, CheckCircle2, Clock, ImagePlus, Loader2, ShieldAlert, X } from "lucide-react";
import { toast } from "sonner";

import { AvatarWithSkeleton } from "@/components/ui/avatar-with-skeleton";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MediaAvatarUpload } from "@/components/media/media-avatar-upload";
import { Textarea } from "@/components/ui/textarea";
import { getIntlLocale } from "@/i18n/locales";
import { respondRentalDeduction } from "@/services/rental-deductions-service";
import { formatEquipmentListingRate } from "@/utils/inventory";

type SettlementInfo = {
  returnsCompletedAt: string | null;
  deductionDeadline: string | null;
  deductionStatus: string | null;
  proposedDeductionAmount: number | null;
  renterResponseDeadline: string | null;
  finalDeductionAmount: number | null;
  depositRefundAmount: number | null;
  settledAt: string | null;
};

type ItemDeductionCardProps = {
  itemId: string;
  settlement?: SettlementInfo | null;
  currency?: string | null;
};

function formatDate(value: string | null | undefined, intlLocale: string, withTime = false) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(intlLocale, {
    dateStyle: "medium",
    ...(withTime ? { timeStyle: "short" as const } : {}),
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

export function ItemDeductionCard({
  itemId,
  settlement,
  currency = "VND",
}: ItemDeductionCardProps) {
  const t = useTranslations("orders");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const router = useRouter();

  const [isDisputeOpen, setIsDisputeOpen] = useState(false);
  const [isAcceptOpen, setIsAcceptOpen] = useState(false);
  const acceptRequestRef = useRef(false);
  const [disputeReason, setDisputeReason] = useState("");
  const [uploadedMedia, setUploadedMedia] = useState<Array<{ mediaId: string; previewUrl: string }>>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAccepting, setIsAccepting] = useState(false);

  if (!settlement || !settlement.deductionStatus) {
    return null;
  }

  const { deductionStatus, proposedDeductionAmount, finalDeductionAmount, renterResponseDeadline } = settlement;

  const handleAcceptDeduction = async () => {
    if (acceptRequestRef.current) return;
    acceptRequestRef.current = true;
    setIsAccepting(true);
    try {
      const result = await respondRentalDeduction(itemId, {
        decision: "ACCEPT",
      });

      if (!result.success) {
        toast.error(result.error.message || t("deductionCard.acceptError"));
        return;
      }

      setIsAcceptOpen(false);
      toast.success(t("deductionCard.acceptSuccess"));
      router.refresh();
    } catch {
      toast.error(t("deductionCard.acceptException"));
    } finally {
      acceptRequestRef.current = false;
      setIsAccepting(false);
    }
  };

  const handleRemovePhoto = (indexToRemove: number) => {
    setUploadedMedia((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleDisputeSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!disputeReason.trim()) {
      toast.error(t("deductionCard.disputeNoReason"));
      return;
    }

    setIsSubmitting(true);
    try {
      const mediaIds = uploadedMedia.map((m) => m.mediaId);
      const result = await respondRentalDeduction(itemId, {
        decision: "DISPUTE",
        disputeReason: disputeReason.trim(),
        evidenceMediaIds: mediaIds,
      });

      if (!result.success) {
        toast.error(result.error.message || t("deductionCard.disputeError"));
        return;
      }

      toast.success(t("deductionCard.disputeSuccess"));
      setIsDisputeOpen(false);
      router.refresh();
    } catch {
      toast.error(t("deductionCard.disputeException"));
    } finally {
      setIsSubmitting(false);
    }
  };

  // 1. Proposed deduction is waiting for Renter response
  if (deductionStatus === "SUBMITTED") {
    return (
      <>
        <div data-testid="deduction-card" className="mt-3 space-y-3 rounded-lg border border-border p-4 text-sm text-foreground">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <div className="flex-1 space-y-1">
              <h4 className="font-semibold text-foreground text-sm">
                {t("deductionCard.submittedTitle")}
              </h4>
              <p className="text-muted-foreground">
                {t("deductionCard.submittedBodyPrefix")}
                <strong className="font-semibold text-foreground text-sm">
                  {formatEquipmentListingRate(proposedDeductionAmount || 0, currency)}
                </strong>
              </p>
              {renterResponseDeadline && (
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Clock className="size-3.5 shrink-0" /> {t("deductionCard.responseDeadline", { date: formatDate(renterResponseDeadline, intlLocale, true) })}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              className="bg-emerald-600 text-white hover:bg-emerald-700"
              disabled={isAccepting}
              onClick={() => setIsAcceptOpen(true)}
              size="sm"
              type="button"
            >
              {isAccepting ? (
                <>
                  <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                  {t("deductionCard.processing")}
                </>
              ) : (
                <>
                  <CheckCircle2 className="mr-1.5 size-3.5" />
                  {t("deductionCard.acceptButton")}
                </>
              )}
            </Button>
            <Button
              disabled={isAccepting}
              onClick={() => setIsDisputeOpen(true)}
              size="sm"
              type="button"
              variant="secondary"
            >
              <ShieldAlert className="mr-1.5 size-3.5" />
              {t("deductionCard.disputeButton")}
            </Button>
          </div>
        </div>

        <ConfirmDialog
          open={isAcceptOpen}
          onOpenChange={setIsAcceptOpen}
          title={t("deductionCard.acceptDialogTitle")}
          description={t("deductionCard.confirmAcceptAmount", { amount: formatEquipmentListingRate(proposedDeductionAmount ?? 0, currency) })}
          confirmLabel={t("deductionCard.acceptButton")}
          cancelLabel={t("deductionCard.cancel")}
          submittingLabel={t("deductionCard.processing")}
          isSubmitting={isAccepting}
          onConfirm={() => void handleAcceptDeduction()}
          icon={<CheckCircle2 className="size-5" />}
        />

        {/* Dispute Modal */}
        <Dialog onOpenChange={setIsDisputeOpen} open={isDisputeOpen}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
            <DialogHeader>
              <div className="flex items-center gap-2 text-amber-700">
                <ShieldAlert className="size-5 shrink-0" />
                <DialogTitle>{t("deductionCard.disputeDialogTitle")}</DialogTitle>
              </div>
              <DialogDescription>
                {t("deductionCard.disputeDialogDescBefore")}
                <strong>{formatEquipmentListingRate(proposedDeductionAmount || 0, currency)}</strong>{t("deductionCard.disputeDialogDescAfter")}
              </DialogDescription>
            </DialogHeader>

            <form className="space-y-4 py-2" onSubmit={handleDisputeSubmit}>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground" htmlFor="dispute-reason">
                  {t("deductionCard.disputeReasonLabel")} <span className="text-red-500">*</span>
                </label>
                <Textarea
                  id="dispute-reason"
                  maxLength={2000}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  placeholder={t("deductionCard.disputeReasonPlaceholder")}
                  required
                  rows={3}
                  value={disputeReason}
                />
              </div>

              {/* Photo upload via MediaAvatarUpload */}
              <div className="space-y-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <ImagePlus className="size-3.5 text-primary" />
                  {t("deductionCard.evidencePhotosLabel", { count: uploadedMedia.length })}
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <MediaAvatarUpload
                    accept="image/*"
                    disabled={isSubmitting}
                    mode="multiple"
                    onChange={(_, upload) => {
                      const uploads = Array.isArray(upload) ? upload : [upload];
                      setUploadedMedia((prev) => {
                        const newMedia = uploads.map((res) => ({
                          mediaId: res.mediaId,
                          previewUrl: res.previewUrl || `/api/v1/media/${encodeURIComponent(res.mediaId)}/content`,
                        }));
                        return [...prev, ...newMedia].slice(0, 10);
                      });
                    }}
                    size="md"
                    uploadLabel={t("deductionCard.addPhoto")}
                    variant="add"
                  />

                  {uploadedMedia.map((photo, idx) => (
                    <div
                      className="relative size-20 rounded-lg"
                      key={photo.mediaId}
                    >
                      <div className="size-full overflow-hidden rounded-lg border border-border bg-background">
                        <AvatarWithSkeleton
                          alt={t("deductionCard.evidencePhotoAlt", { index: idx + 1 })}
                          className="size-full rounded-lg"
                          fallback={`${idx + 1}`}
                          imageClassName="object-cover"
                          src={photo.previewUrl}
                        />
                      </div>
                      <button
                        aria-label={t("deductionCard.removePhotoAria", { index: idx + 1 })}
                        className="absolute -right-2 -top-2 z-20 flex size-6 cursor-pointer items-center justify-center rounded-full bg-red-600 text-white shadow-md ring-2 ring-white hover:bg-red-700 transition-transform hover:scale-110"
                        onClick={() => handleRemovePhoto(idx)}
                        title={t("deductionCard.removePhotoTitle")}
                        type="button"
                      >
                        <X className="size-3.5 stroke-[2.5]" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <DialogFooter className="pt-2">
                <Button
                  disabled={isSubmitting}
                  onClick={() => setIsDisputeOpen(false)}
                  type="button"
                  variant="secondary"
                >
                  {t("deductionCard.cancel")}
                </Button>
                <Button
                  className="bg-amber-600 text-white hover:bg-amber-700"
                  disabled={isSubmitting || !disputeReason.trim()}
                  type="submit"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="mr-2 size-4 animate-spin" />
                      {t("deductionCard.submitting")}
                    </>
                  ) : (
                    t("deductionCard.submitDispute")
                  )}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  // 2. Disputed status
  if (deductionStatus === "DISPUTED") {
    return (
      <div data-testid="deduction-card" className="mt-3 flex items-start gap-2 rounded-lg border border-border p-4 text-sm text-foreground">
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
        <div className="space-y-1">
          <span className="font-semibold text-foreground">
            {t("deductionCard.disputedTitle")}
          </span>
          <p className="text-muted-foreground">
            {t("deductionCard.disputedBody", {
              amount: formatEquipmentListingRate(proposedDeductionAmount || 0, currency),
            })}
          </p>
        </div>
      </div>
    );
  }

  // 3. Accepted or Resolved
  if (deductionStatus === "ACCEPTED" || deductionStatus === "RESOLVED") {
    return (
      <div data-testid="deduction-card" className="mt-3 flex items-start gap-2 rounded-lg border border-border p-4 text-sm text-foreground">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
        <div className="space-y-1">
          <span className="font-semibold text-foreground">
            {deductionStatus === "RESOLVED"
              ? t("deductionCard.resolvedTitle")
              : t("deductionCard.acceptedTitle")}
          </span>
          <p className="text-muted-foreground">
            {t("deductionCard.finalizedBodyBefore")}
            <strong>{formatEquipmentListingRate(finalDeductionAmount ?? proposedDeductionAmount ?? 0, currency)}</strong>
            {t("deductionCard.finalizedBodyAfter")}
          </p>
        </div>
      </div>
    );
  }

  return null;
}
