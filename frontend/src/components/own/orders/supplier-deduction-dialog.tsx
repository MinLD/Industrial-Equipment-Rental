"use client";

import { useEffect, useMemo, useState } from "react";
import { ImagePlus, Loader2, ShieldAlert, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";

import { AvatarWithSkeleton } from "@/components/ui/avatar-with-skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import {
  DEFAULT_DAMAGE_LEVELS,
  getDamageLevels,
  proposeRentalDeduction,
} from "@/services/rental-deductions-service";
import type { DamageLevel } from "@/types/rental-deductions";

function formatRate(
  amount: number | null | undefined,
  currency: string | null | undefined,
  intlLocale: string,
): string {
  if (amount == null || !Number.isFinite(amount)) return "—";
  if (currency) {
    try {
      return new Intl.NumberFormat(intlLocale, {
        style: "currency",
        currency,
        currencyDisplay: "code",
      }).format(amount);
    } catch {
      // Preserve non-ISO currency codes.
    }
  }
  return `${new Intl.NumberFormat(intlLocale).format(amount)}${currency ? ` ${currency}` : ""}`;
}

type DamagedAsset = {
  assignmentId: string;
  assetId: string;
  label?: string;
};

type SupplierDeductionDialogProps = {
  itemId: string;
  itemName: string;
  maxDepositAmount: number;
  currency?: string | null;
  damagedAssets: DamagedAsset[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
};

export function SupplierDeductionDialog({
  itemId,
  itemName,
  maxDepositAmount,
  currency = "VND",
  damagedAssets,
  open,
  onOpenChange,
  onSuccess,
}: SupplierDeductionDialogProps) {
  const t = useTranslations("own");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const [damageLevels, setDamageLevels] = useState<DamageLevel[]>(DEFAULT_DAMAGE_LEVELS);
  const [selectedLevels, setSelectedLevels] = useState<Record<string, number>>({});
  const [description, setDescription] = useState("");
  const [uploadedMedia, setUploadedMedia] = useState<Array<{ mediaId: string; previewUrl: string }>>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Fetch damage levels from backend when opened
  useEffect(() => {
    if (!open) return;

    let isMounted = true;
    getDamageLevels().then((res) => {
      if (isMounted && res.success && res.data?.length) {
        setDamageLevels(res.data);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [open]);

  // Only levels >= 1 are selectable for RETURNED_DAMAGED units
  const selectableLevels = useMemo(
    () => damageLevels.filter((lvl) => lvl.level >= 1),
    [damageLevels],
  );

  const handleRemovePhoto = (indexToRemove: number) => {
    setUploadedMedia((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!damagedAssets.length) {
      toast.error(t("orders.deductionDialog.validation.noDamagedAssets"));
      return;
    }

    // Validate that each damaged unit has level >= 1
    const assessments = damagedAssets.map((asset) => {
      const level = selectedLevels[asset.assetId] ?? 1;
      return {
        assetId: asset.assetId,
        level,
      };
    });

    const hasInvalidLevel = assessments.some((a) => a.level < 1);
    if (hasInvalidLevel) {
      toast.error(t("orders.deductionDialog.validation.invalidLevel"));
      return;
    }

    if (!description.trim()) {
      toast.error(t("orders.deductionDialog.validation.missingDesc"));
      return;
    }

    if (!uploadedMedia.length) {
      toast.error(t("orders.deductionDialog.validation.missingPhoto"));
      return;
    }

    setIsSubmitting(true);
    try {
      const mediaIds = uploadedMedia.map((m) => m.mediaId);

      const result = await proposeRentalDeduction(itemId, {
        assessments,
        damageDescription: description.trim(),
        evidenceMediaIds: mediaIds,
      });

      if (!result.success) {
        toast.error(result.error.message || t("orders.deductionDialog.toast.error"));
        return;
      }

      const amountFormatted = formatRate(
        result.data.deductionAmount,
        currency,
        intlLocale,
      );
      toast.success(
        t("orders.deductionDialog.toast.success", { amount: amountFormatted }),
      );
      onOpenChange(false);
      onSuccess?.();
    } catch {
      toast.error(t("orders.deductionDialog.toast.exception"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="detail-view max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2 text-primary">
            <ShieldAlert className="size-5 shrink-0" />
            <DialogTitle>{t("orders.deductionDialog.title")}</DialogTitle>
          </div>
          <DialogDescription>
            {t("orders.deductionDialog.descriptionPrefix")} <strong>{itemName}</strong>.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4 py-2" onSubmit={handleSubmit}>
          {/* Max deposit note */}
          <div className="flex items-center justify-between rounded-lg border border-border/80 bg-muted/40 p-3 text-xs">
            <span className="text-muted-foreground">{t("orders.deductionDialog.maxDepositLabel")}</span>
            <strong className="text-sm font-bold text-foreground">
              {formatRate(maxDepositAmount, currency, intlLocale)}
            </strong>
          </div>

          {/* Damaged machines assessment list */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-foreground">
                {t("orders.deductionDialog.assessmentSectionLabel", { count: damagedAssets.length })}{" "}
                <span className="text-red-500">*</span>
              </label>
            </div>

            <div className="space-y-2.5">
              {damagedAssets.map((asset, index) => {
                const currentLevel = selectedLevels[asset.assetId] ?? 1;
                const activeLevelDetail = selectableLevels.find((l) => l.level === currentLevel);

                return (
                  <div
                    className="space-y-2 rounded-lg border border-border/80 bg-muted/20 p-3 text-xs"
                    key={asset.assetId}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-foreground">
                        {asset.label ||
                          t("orders.deductionDialog.machineFallback", {
                            index: index + 1,
                            id: asset.assetId.slice(-8),
                          })}
                      </span>
                      <Badge variant="destructive">{t("orders.deductionDialog.damagedBadge")}</Badge>
                    </div>

                    <div className="space-y-1">
                      <label
                        className="text-[11px] font-medium text-muted-foreground block"
                        htmlFor={`damage-level-${asset.assetId}`}
                      >
                        {t("orders.deductionDialog.damageLevelLabel")}
                      </label>
                      <select
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground shadow-2xs focus-visible:outline-2 focus-visible:outline-primary"
                        id={`damage-level-${asset.assetId}`}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setSelectedLevels((prev) => ({ ...prev, [asset.assetId]: val }));
                        }}
                        value={currentLevel}
                      >
                        {selectableLevels.map((lvl) => (
                          <option key={lvl.level} value={lvl.level}>
                            {t("orders.deductionDialog.levelOption", {
                              level: lvl.level,
                              name: lvl.name,
                              percent: lvl.percent,
                            })}
                          </option>
                        ))}
                      </select>
                      {activeLevelDetail && (
                        <p className="text-[11px] text-muted-foreground italic">
                          {activeLevelDetail.description}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Damage description */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground" htmlFor="supplier-damage-description">
              {t("orders.deductionDialog.damageDescLabel")} <span className="text-red-500">*</span>
            </label>
            <Textarea
              id="supplier-damage-description"
              maxLength={2000}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("orders.deductionDialog.damageDescPlaceholder")}
              required
              rows={3}
              value={description}
            />
          </div>

          {/* Photo upload via MediaAvatarUpload */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <ImagePlus className="size-3.5 text-primary" />
              {t("orders.deductionDialog.evidencePhotosLabel", { count: uploadedMedia.length })}{" "}
              <span className="text-red-500">*</span>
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
                uploadLabel={t("common.addPhoto")}
                variant="add"
              />

              {uploadedMedia.map((photo, idx) => (
                <div
                  className="relative size-20 rounded-lg"
                  key={photo.mediaId}
                >
                  <div className="size-full overflow-hidden rounded-lg border border-border bg-background">
                    <AvatarWithSkeleton
                      alt={t("orders.deductionDialog.evidencePhotoAlt", { index: idx + 1 })}
                      className="size-full rounded-lg"
                      fallback={`${idx + 1}`}
                      imageClassName="object-cover"
                      src={photo.previewUrl}
                    />
                  </div>
                  <button
                    aria-label={t("common.deletePhotoAria", { index: idx + 1 })}
                    className="absolute -right-2 -top-2 z-20 flex size-6 cursor-pointer items-center justify-center rounded-full bg-red-600 text-white shadow-md ring-2 ring-white hover:bg-red-700 transition-transform hover:scale-110"
                    onClick={() => handleRemovePhoto(idx)}
                    title={t("common.deleteThisPhoto")}
                    type="button"
                  >
                    <X className="size-3.5 stroke-[2.5]" />
                  </button>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {t("orders.deductionDialog.evidencePhotosHelp")}
            </p>
          </div>

          <p className="text-[11px] text-muted-foreground italic">
            {t("orders.deductionDialog.systemCalcNote")}
          </p>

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
              disabled={
                isSubmitting ||
                !description.trim() ||
                !uploadedMedia.length ||
                damagedAssets.length === 0
              }
              type="submit"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  {t("orders.deductionDialog.submitting")}
                </>
              ) : (
                t("orders.deductionDialog.confirmButton")
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
