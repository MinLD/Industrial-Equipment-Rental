"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Calendar, ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";

import { AvatarWithSkeleton } from "@/components/ui/avatar-with-skeleton";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { MediaAvatarUpload } from "@/components/media/media-avatar-upload";
import { Textarea } from "@/components/ui/textarea";
import { UnitHandoverEvidence } from "./unit-handover-evidence";
import { createReturnRequestSchema } from "@/lib/validations/rental-returns";
import type { RenterUnit } from "@/types/rental-returns";
import { createReturnRequest } from "@/services/rental-returns-service";

type ReturnRequestDialogProps = {
  itemId: string;
  itemName: string;
  units: RenterUnit[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
};

function formatLocalDefaultDateTime(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function ReturnRequestDialog({
  itemId,
  itemName,
  units,
  open,
  onOpenChange,
  onSuccess,
}: ReturnRequestDialogProps) {
  const t = useTranslations("orders");
  const router = useRouter();

  const eligibleUnits = units.filter(
    (unit) =>
      unit.canRequestReturn !== false &&
      !unit.hasOpenReturnRequest &&
      unit.status !== "RELEASED" &&
      !unit.status.startsWith("RETURNED"),
  );

  const [selectedAssignmentIds, setSelectedAssignmentIds] = useState<string[]>(() =>
    eligibleUnits.map((u) => u.assignmentId),
  );
  const [actualReturnAt, setActualReturnAt] = useState<string>(formatLocalDefaultDateTime);
  const [note, setNote] = useState("");
  const [uploadedMedia, setUploadedMedia] = useState<Record<string, Array<{ mediaId: string; previewUrl: string }>>>({});
  const [uploadingUnits, setUploadingUnits] = useState<Record<string, boolean>>({});
  const isUploading = Object.values(uploadingUnits).some(Boolean);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleToggleUnit = (assignmentId: string) => {
    setSelectedAssignmentIds((prev) =>
      prev.includes(assignmentId)
        ? prev.filter((id) => id !== assignmentId)
        : [...prev, assignmentId],
    );
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedAssignmentIds(eligibleUnits.map((u) => u.assignmentId));
    } else {
      setSelectedAssignmentIds([]);
    }
  };

  const handleRemovePhoto = (assignmentId: string, indexToRemove: number) => {
    setUploadedMedia((prev) => ({ ...prev, [assignmentId]: (prev[assignmentId] ?? []).filter((_, idx) => idx !== indexToRemove) }));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (isSubmitting || isUploading) return;

    if (!selectedAssignmentIds.length) {
      toast.error(t("returnRequestDialog.errorNoUnits"));
      return;
    }

    if (!actualReturnAt) {
      toast.error(t("returnRequestDialog.errorNoTime"));
      return;
    }

    const returnTime = new Date(actualReturnAt);
    if (Number.isNaN(returnTime.getTime()) || returnTime > new Date()) {
      toast.error(t("returnRequestDialog.errorFutureTime"));
      return;
    }

    const selectedUnits = eligibleUnits.filter((unit) => selectedAssignmentIds.includes(unit.assignmentId));
    const missingPhoto = selectedUnits.find((unit) => !(uploadedMedia[unit.assignmentId]?.length));
    if (missingPhoto) {
      toast.error(t("returnRequestDialog.errorMissingPhoto", { code: missingPhoto.assignmentId.slice(-8) }));
      return;
    }
    const parsed = createReturnRequestSchema.safeParse({
      actualReturnAt: returnTime.toISOString(),
      note: note.trim() || null,
      units: selectedUnits.map((unit) => ({
        rentalUnitAssignmentId: unit.assignmentId,
        mediaIds: (uploadedMedia[unit.assignmentId] ?? []).map((media) => media.mediaId),
      })),
    });
    if (!parsed.success) { toast.error(parsed.error.issues[0].message); return; }

    setIsSubmitting(true);
    try {
      const result = await createReturnRequest(itemId, parsed.data);

      if (!result.success) {
        toast.error(result.error.message || t("returnRequestDialog.errorSubmit"));
        return;
      }

      toast.success(t("returnRequestDialog.success"));
      onOpenChange(false);
      router.refresh();
      onSuccess?.();
    } catch {
      toast.error(t("returnRequestDialog.errorException"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const isAllSelected =
    eligibleUnits.length > 0 && selectedAssignmentIds.length === eligibleUnits.length;

  return (
    <Dialog onOpenChange={(value) => { if (!isSubmitting && !isUploading) onOpenChange(value); }} open={open}>
      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="shrink-0 border-b border-border px-5 py-4 pr-12">
          <DialogTitle>{t("returnRequestDialog.title")}</DialogTitle>
          <DialogDescription>
            {t("returnRequestDialog.descriptionPrefix")}<strong>{itemName}</strong>.
          </DialogDescription>
        </DialogHeader>

        <form className="flex min-h-0 flex-1 flex-col" onSubmit={handleSubmit}>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4" data-testid="return-request-scroll-body">
            {/* Unit selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground">
                  {t("returnRequestDialog.selectUnitsLabel", {
                    selected: selectedAssignmentIds.length,
                    total: eligibleUnits.length,
                  })}
                </label>
                {eligibleUnits.length > 1 && (
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Checkbox
                      checked={isAllSelected}
                      disabled={isSubmitting || isUploading}
                      id="select-all-units"
                      onCheckedChange={(checked) => handleSelectAll(Boolean(checked))}
                    />
                    <label className="cursor-pointer" htmlFor="select-all-units">
                      {t("returnRequestDialog.selectAll")}
                    </label>
                  </div>
                )}
              </div>

              {eligibleUnits.length === 0 ? (
                <p className="rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  {t("returnRequestDialog.noEligibleUnits")}
                </p>
              ) : (
                <div className="space-y-3">
                  {eligibleUnits.map((unit, index) => {
                    const isChecked = selectedAssignmentIds.includes(unit.assignmentId);
                    const unitCode = unit.assignmentId.slice(-8);
                    return (
                      <div
                        className="space-y-3 rounded-lg border border-border p-3 text-xs"
                        key={unit.assignmentId}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label
                            className="flex cursor-pointer items-center gap-2 font-medium"
                            htmlFor={`unit-${unit.assignmentId}`}
                          >
                            <Checkbox
                              checked={isChecked}
                              disabled={isSubmitting || isUploading}
                              id={`unit-${unit.assignmentId}`}
                              onCheckedChange={() => handleToggleUnit(unit.assignmentId)}
                            />
                            <span>{t("returnRequestDialog.unitLabel", { index: index + 1 })}</span>
                          </label>
                          <span className="text-[11px] text-muted-foreground font-mono">
                            {unitCode}
                          </span>
                        </div>
                        {isChecked && (
                          <div className="grid gap-4 sm:grid-cols-2">
                            <UnitHandoverEvidence itemId={itemId} units={[unit]} showLabel={false} />
                            <div className="space-y-2">
                              <p className="flex items-center gap-1 font-semibold">
                                <ImagePlus className="size-3.5" />
                                {t("returnRequestDialog.returnPhotosLabel", { count: uploadedMedia[unit.assignmentId]?.length ?? 0 })}
                              </p>
                              <p className="text-muted-foreground">{t("returnRequestDialog.returnPhotosHint")}</p>
                              <div className="flex flex-wrap gap-3">
                                <MediaAvatarUpload
                                  accept="image/*" mode="multiple" variant="add" size="md"
                                  disabled={isSubmitting || isUploading || (uploadedMedia[unit.assignmentId]?.length ?? 0) >= 10}
                                  maxFiles={10 - (uploadedMedia[unit.assignmentId]?.length ?? 0)}
                                  uploadLabel={t("returnRequestDialog.uploadPhotoLabel", { code: unitCode })}
                                  onUploadingChange={(uploading) => setUploadingUnits((prev) => ({ ...prev, [unit.assignmentId]: uploading }))}
                                  onChange={(_, upload) => {
                                    const uploads = Array.isArray(upload) ? upload : [upload];
                                    setUploadedMedia((prev) => ({
                                      ...prev,
                                      [unit.assignmentId]: [...(prev[unit.assignmentId] ?? []), ...uploads.map((media) => ({ mediaId: media.mediaId, previewUrl: media.previewUrl }))],
                                    }));
                                  }}
                                />
                                {(uploadedMedia[unit.assignmentId] ?? []).map((photo, photoIndex) => (
                                  <div className="relative size-20" key={photo.mediaId}>
                                    <AvatarWithSkeleton alt={t("returnRequestDialog.photoAlt", { code: unitCode, index: photoIndex + 1 })} className="size-full rounded-lg" imageClassName="object-cover" fallback={`${photoIndex + 1}`} src={photo.previewUrl} />
                                    <button aria-label={t("returnRequestDialog.removePhotoAria", { index: photoIndex + 1, code: unitCode })} className="absolute right-1 top-1 z-20 flex size-6 items-center justify-center rounded-full bg-red-600 text-white shadow-sm" disabled={isSubmitting || isUploading} onClick={() => handleRemovePhoto(unit.assignmentId, photoIndex)} type="button"><X className="size-4" /></button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Actual return datetime */}
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-foreground" htmlFor="return-datetime">
                <Calendar className="size-3.5 text-primary" />
                {t("returnRequestDialog.returnDatetimeLabel")}
              </label>
              <Input
                id="return-datetime"
                max={formatLocalDefaultDateTime()}
                onChange={(e) => setActualReturnAt(e.target.value)}
                required
                type="datetime-local"
                value={actualReturnAt}
              />
              <p className="text-[11px] text-muted-foreground">
                {t("returnRequestDialog.returnDatetimeHint")}
              </p>
            </div>

            {/* Note */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground" htmlFor="return-note">
                {t("returnRequestDialog.noteLabel")}
              </label>
              <Textarea
                id="return-note"
                maxLength={2000}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t("returnRequestDialog.notePlaceholder")}
                rows={2}
                value={note}
              />
            </div>

          </div>
          <DialogFooter className="shrink-0 border-t border-border bg-background px-5 py-4">
            <Button
              disabled={isSubmitting || isUploading}
              onClick={() => onOpenChange(false)}
              type="button"
              variant="secondary"
            >
              {t("returnRequestDialog.cancel")}
            </Button>
            <Button
              disabled={
                isSubmitting || isUploading ||
                eligibleUnits.length === 0 ||
                selectedAssignmentIds.length === 0
              }
              type="submit"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  {t("returnRequestDialog.submitting")}
                </>
              ) : (
                t("returnRequestDialog.submit")
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
