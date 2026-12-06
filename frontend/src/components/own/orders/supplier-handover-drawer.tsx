"use client";

import { useEffect, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  FileCheck,
  ImagePlus,
  Loader2,
  Package,
  User,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { FormDrawer } from "@/components/forms/form-drawer";
import { AvatarWithSkeleton } from "@/components/ui/avatar-with-skeleton";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { MediaAvatarUpload } from "@/components/media/media-avatar-upload";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { handoverItem } from "@/services/rental-returns-service";
import type { ConditionEnum, HandoverUnitDto } from "@/types/rental-returns";
import type { SupplierOrderItem } from "@/types/supplier-orders";

type SupplierHandoverDrawerProps = {
  items: SupplierOrderItem[];
  subOrderCode?: string | null;
  subOrderId?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  defaultRecipientName?: string | null;
  defaultRecipientPhone?: string | null;
};

type UnitHandoverFormState = {
  selected: boolean;
  condition: ConditionEnum;
  note: string;
  uploadedMedia: Array<{ mediaId: string; previewUrl: string }>;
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

type HandoverDraft = {
  actualHandoverAt?: string;
  generalNote?: string;
  isSubstituteRecipient?: boolean;
  substituteName?: string;
  substitutePhone?: string;
  unitStates?: Record<string, UnitHandoverFormState>;
};

function readSessionDraft(key: string | null): HandoverDraft | null {
  if (!key || typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as HandoverDraft) : null;
  } catch {
    return null;
  }
}

export function SupplierHandoverDrawer({
  items,
  subOrderCode,
  subOrderId,
  open,
  onOpenChange,
  onSuccess,
  defaultRecipientName,
  defaultRecipientPhone,
}: SupplierHandoverDrawerProps) {
  const t = useTranslations("own");
  // Only items that can be handed over (or all items if in draft/ready)
  const handoverableItems = items.filter(
    (it) => it.status === "AWAITING_HANDOVER" || !it.handover?.actualHandoverAt,
  );

  const effectiveSubOrderId = subOrderId ?? subOrderCode;
  const storageKey = effectiveSubOrderId ? `indurental:handover-draft:${effectiveSubOrderId}` : null;

  const [actualHandoverAt, setActualHandoverAt] = useState<string>(
    () => readSessionDraft(storageKey)?.actualHandoverAt ?? formatLocalDefaultDateTime(),
  );
  const [generalNote, setGeneralNote] = useState<string>(
    () => readSessionDraft(storageKey)?.generalNote ?? "",
  );
  const [isSubstituteRecipient, setIsSubstituteRecipient] = useState<boolean>(
    () => readSessionDraft(storageKey)?.isSubstituteRecipient ?? false,
  );
  const [substituteName, setSubstituteName] = useState<string>(
    () => readSessionDraft(storageKey)?.substituteName ?? "",
  );
  const [substitutePhone, setSubstitutePhone] = useState<string>(
    () => readSessionDraft(storageKey)?.substitutePhone ?? "",
  );
  const [substituteErrors, setSubstituteErrors] = useState<{ name?: string; phone?: string }>({});
  const [unitStates, setUnitStates] = useState<Record<string, UnitHandoverFormState>>(() => {
    const draft = readSessionDraft(storageKey);
    if (draft?.unitStates && typeof draft.unitStates === "object") {
      return draft.unitStates;
    }
    const init: Record<string, UnitHandoverFormState> = {};
    for (const it of items) {
      for (const u of it.units ?? []) {
        init[u.assignmentId] = {
          selected: true,
          condition: "NORMAL",
          note: "",
          uploadedMedia: [],
        };
      }
    }
    return init;
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Persist draft to sessionStorage while editing
  useEffect(() => {
    if (!storageKey || typeof window === "undefined" || !open) return;
    try {
      const draft = {
        actualHandoverAt,
        generalNote,
        isSubstituteRecipient,
        substituteName,
        substitutePhone,
        unitStates,
      };
      sessionStorage.setItem(storageKey, JSON.stringify(draft));
    } catch {}
  }, [storageKey, open, actualHandoverAt, generalNote, isSubstituteRecipient, substituteName, substitutePhone, unitStates]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (isSubmitting) return;
    if (!nextOpen && storageKey && typeof window !== "undefined") {
      try {
        sessionStorage.removeItem(storageKey);
      } catch {}
    }
    onOpenChange(nextOpen);
  };

  if (!open) {
    return null;
  }

  const getUnitState = (assignmentId: string): UnitHandoverFormState => {
    return (
      unitStates[assignmentId] ?? {
        selected: true,
        condition: "NORMAL",
        note: "",
        uploadedMedia: [],
      }
    );
  };

  const handleToggleUnit = (assignmentId: string) => {
    setUnitStates((prev) => {
      const current = prev[assignmentId] ?? {
        selected: true,
        condition: "NORMAL",
        note: "",
        uploadedMedia: [],
      };
      return {
        ...prev,
        [assignmentId]: { ...current, selected: !current.selected },
      };
    });
  };

  const handleConditionChange = (assignmentId: string, condition: ConditionEnum) => {
    setUnitStates((prev) => ({
      ...prev,
      [assignmentId]: {
        ...(prev[assignmentId] ?? { selected: true, condition: "NORMAL", note: "", uploadedMedia: [] }),
        condition,
      },
    }));
  };

  const handleUnitNoteChange = (assignmentId: string, note: string) => {
    setUnitStates((prev) => ({
      ...prev,
      [assignmentId]: {
        ...(prev[assignmentId] ?? { selected: true, condition: "NORMAL", note: "", uploadedMedia: [] }),
        note,
      },
    }));
  };

  const handleRemovePhoto = (assignmentId: string, indexToRemove: number) => {
    setUnitStates((prev) => ({
      ...prev,
      [assignmentId]: {
        ...(prev[assignmentId] ?? { selected: true, condition: "NORMAL", note: "", uploadedMedia: [] }),
        uploadedMedia: (prev[assignmentId]?.uploadedMedia ?? []).filter((_, idx) => idx !== indexToRemove),
      },
    }));
  };

  // Count total selected units
  const totalSelectedUnits = Object.values(unitStates).filter((u) => u.selected).length;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!actualHandoverAt) {
      toast.error(t("orders.handoverDrawer.validation.missingTime"));
      return;
    }

    const handoverTime = new Date(actualHandoverAt);
    if (Number.isNaN(handoverTime.getTime()) || handoverTime > new Date()) {
      toast.error(t("orders.handoverDrawer.validation.futureTime"));
      return;
    }

    // Find which items have selected units
    const itemsToSubmit = handoverableItems.filter((it) =>
      (it.units ?? []).some((u) => getUnitState(u.assignmentId).selected),
    );

    if (!itemsToSubmit.length || totalSelectedUnits === 0) {
      toast.error(t("orders.handoverDrawer.validation.noUnitSelected"));
      return;
    }

    // Enforce that each selected unit must have at least 1 proof photo
    for (const it of itemsToSubmit) {
      for (const [idx, u] of (it.units ?? []).entries()) {
        const st = getUnitState(u.assignmentId);
        if (st.selected && !st.uploadedMedia.length) {
          toast.error(
            t("orders.handoverDrawer.validation.missingUnitPhoto", {
              index: idx + 1,
              id: u.assignmentId.slice(-8),
              name: it.name || t("common.rentalEquipment"),
            }),
          );
          return;
        }
      }
    }

    if (isSubstituteRecipient) {
      const errs: { name?: string; phone?: string } = {};
      if (!substituteName.trim()) {
        errs.name = t("orders.handoverDrawer.validation.missingSubName");
      }
      if (!substitutePhone.trim()) {
        errs.phone = t("orders.handoverDrawer.validation.missingSubPhone");
      } else if (!/^(?:0|\+84)\d{9}$/.test(substitutePhone.trim())) {
        errs.phone = t("orders.handoverDrawer.validation.invalidSubPhone");
      }
      if (Object.keys(errs).length > 0) {
        setSubstituteErrors(errs);
        toast.error(t("orders.handoverDrawer.validation.checkSubInfo"));
        return;
      }
    }

    const actualRecipientName = isSubstituteRecipient
      ? substituteName.trim()
      : defaultRecipientName?.trim() || null;
    const actualRecipientPhone = isSubstituteRecipient
      ? substitutePhone.trim()
      : defaultRecipientPhone?.trim() || null;

    setIsSubmitting(true);
    try {
      // Execute handover for all items that have selected units
      const requests = itemsToSubmit.map((it) => {
        const selectedUnits = (it.units ?? []).filter((u) => getUnitState(u.assignmentId).selected);
        const handoverUnits: HandoverUnitDto[] = selectedUnits.map((u) => {
          const st = getUnitState(u.assignmentId);
          return {
            assignmentId: u.assignmentId,
            condition: st.condition,
            note: st.note.trim() || null,
            mediaIds: st.uploadedMedia.map((m) => m.mediaId),
          };
        });

        return handoverItem(it.rentalItemId, {
          actualHandoverAt: handoverTime.toISOString(),
          note: generalNote.trim() || null,
          confirmed: true,
          units: handoverUnits,
          actualRecipientName,
          actualRecipientPhone,
        });
      });

      const results = await Promise.all(requests);
      const failed = results.find((r) => !r.success);
      if (failed && !failed.success) {
        toast.error(failed.error.message || t("orders.handoverDrawer.toast.error"));
        return;
      }

      toast.success(t("orders.handoverDrawer.toast.success"));
      handleOpenChange(false);
      onSuccess?.();
    } catch {
      toast.error(t("orders.handoverDrawer.toast.exception"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDrawer
      className="detail-view sm:max-w-3xl"
      description={
        subOrderCode
          ? t("orders.handoverDrawer.descriptionWithCode", { code: subOrderCode })
          : t("orders.handoverDrawer.descriptionDefault")
      }
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          <Button
            disabled={isSubmitting}
            onClick={() => handleOpenChange(false)}
            size="sm"
            type="button"
            variant="secondary"
          >
            {t("common.close")}
          </Button>
          <Button
            disabled={isSubmitting || totalSelectedUnits === 0}
            form="handover-form"
            size="sm"
            type="submit"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-1.5 size-4 animate-spin" />
                {t("orders.handoverDrawer.submitting")}
              </>
            ) : (
              <>
                <CheckCircle2 className="mr-1.5 size-4" />
                {t("orders.handoverDrawer.confirmButton", { count: totalSelectedUnits })}
              </>
            )}
          </Button>
        </div>
      }
      onOpenChange={handleOpenChange}
      open={open}
      title={t("orders.handoverDrawer.title")}
    >
      {items.length === 0 ? (
        <div className="py-12 text-center text-sm text-muted-foreground">
          {t("orders.handoverDrawer.emptyItems")}
        </div>
      ) : (
        <form className="space-y-5 p-1 text-xs" id="handover-form" onSubmit={handleSubmit}>
          {/* Actual handover datetime */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-foreground" htmlFor="handover-datetime">
              <Calendar className="size-3.5 text-primary" />
              {t("orders.handoverDrawer.actualHandoverAtLabel")} <span className="text-red-500">*</span>
            </label>
            <Input
              id="handover-datetime"
              max={formatLocalDefaultDateTime()}
              onChange={(e) => setActualHandoverAt(e.target.value)}
              required
              type="datetime-local"
              value={actualHandoverAt}
            />
            <p className="text-[11px] text-muted-foreground">
              {t("orders.handoverDrawer.actualHandoverAtHelp")}
            </p>
          </div>

          {/* Recipient Information */}
          <div className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-3.5">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <User className="size-3.5 text-primary" />
                {t("orders.handoverDrawer.recipientSectionTitle")}
              </label>
              <div className="flex items-center gap-2">
                <Checkbox
                  checked={isSubstituteRecipient}
                  id="substitute-recipient-checkbox"
                  onCheckedChange={(checked) => {
                    setIsSubstituteRecipient(Boolean(checked));
                    if (!checked) {
                      setSubstituteErrors({});
                    }
                  }}
                />
                <label
                  className="cursor-pointer text-xs font-medium text-foreground"
                  htmlFor="substitute-recipient-checkbox"
                >
                  {t("orders.handoverDrawer.substituteCheckbox")}
                </label>
              </div>
            </div>

            {!isSubstituteRecipient ? (
              <div className="grid grid-cols-1 gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                <div>
                  <span className="font-medium text-foreground">{t("orders.handoverDrawer.recipientLabel")} </span>
                  {defaultRecipientName || t("orders.handoverDrawer.noInfo")}
                </div>
                <div>
                  <span className="font-medium text-foreground">{t("orders.handoverDrawer.phoneLabel")} </span>
                  {defaultRecipientPhone || t("orders.handoverDrawer.noInfo")}
                </div>
                <p className="col-span-full text-[11px] italic text-muted-foreground">
                  {t("orders.handoverDrawer.defaultRecipientHint")}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 pt-1">
                <p className="text-[11px] text-muted-foreground">
                  {t("orders.handoverDrawer.substituteHint")}
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label
                      className="text-[11px] font-semibold text-foreground"
                      htmlFor="substitute-recipient-name"
                    >
                      {t("orders.handoverDrawer.substituteNameLabel")}
                    </label>
                    <Input
                      id="substitute-recipient-name"
                      onChange={(e) => {
                        setSubstituteName(e.target.value);
                        if (substituteErrors.name) {
                          setSubstituteErrors((prev) => ({
                            ...prev,
                            name: undefined,
                          }));
                        }
                      }}
                      placeholder={t("orders.handoverDrawer.substituteNamePlaceholder")}
                      value={substituteName}
                    />
                    {substituteErrors.name && (
                      <p className="text-[11px] text-error">
                        {substituteErrors.name}
                      </p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <label
                      className="text-[11px] font-semibold text-foreground"
                      htmlFor="substitute-recipient-phone"
                    >
                      {t("orders.handoverDrawer.substitutePhoneLabel")}
                    </label>
                    <Input
                      id="substitute-recipient-phone"
                      onChange={(e) => {
                        setSubstitutePhone(e.target.value);
                        if (substituteErrors.phone) {
                          setSubstituteErrors((prev) => ({
                            ...prev,
                            phone: undefined,
                          }));
                        }
                      }}
                      placeholder={t("orders.handoverDrawer.substitutePhonePlaceholder")}
                      value={substitutePhone}
                    />
                    {substituteErrors.phone && (
                      <p className="text-[11px] text-error">
                        {substituteErrors.phone}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* General note */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground" htmlFor="handover-note">
              {t("orders.handoverDrawer.generalNoteLabel")}
            </label>
            <Textarea
              id="handover-note"
              maxLength={2000}
              onChange={(e) => setGeneralNote(e.target.value)}
              placeholder={t("orders.handoverDrawer.generalNotePlaceholder")}
              rows={2}
              value={generalNote}
            />
          </div>

          {/* List of all equipment items with checkboxes */}
          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold text-foreground text-xs uppercase tracking-wider flex items-center gap-1.5">
                <FileCheck className="size-3.5 text-primary" />
                {t("orders.handoverDrawer.equipmentListTitle", {
                  itemsCount: items.length,
                  unitsCount: totalSelectedUnits,
                })}
              </h4>
              <span className="text-[11px] text-muted-foreground">{t("orders.handoverDrawer.minOnePhotoHint")}</span>
            </div>

            <div className="space-y-4">
              {items.map((it) => {
                const itemUnits = it.units ?? [];
                const isHandedOver = Boolean(it.handover?.actualHandoverAt);

                return (
                  <div
                    className="rounded-xl border border-border/70 bg-background p-4 space-y-3.5 shadow-2xs"
                    key={it.rentalItemId}
                  >
                    {/* Item Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-2.5">
                      <div className="flex items-center gap-2">
                        <Package className="size-4 text-primary shrink-0" />
                        <div>
                          <h5 className="font-bold text-sm text-foreground">
                            {it.name || t("common.rentalEquipment")}
                          </h5>
                          <p className="text-[11px] text-muted-foreground">
                            {t("orders.handoverDrawer.quantityLabel")}{" "}
                            <strong>{t("orders.handoverDrawer.quantityMachines", { count: it.quantity })}</strong>{" "}
                            {t("orders.handoverDrawer.rentalDaysSuffix", { days: it.rentalDays })}
                          </p>
                        </div>
                      </div>

                      {isHandedOver && (
                        <span className="text-xs text-emerald-700 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="size-3.5" /> {t("orders.handoverDrawer.handedOverBadge")}
                        </span>
                      )}
                    </div>

                    {/* Assigned units with checkboxes */}
                    {itemUnits.length === 0 ? (
                      <p className="rounded border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                        {t("orders.handoverDrawer.noAssignedUnits")}
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {itemUnits.map((u, uIdx) => {
                          const st = getUnitState(u.assignmentId);

                          return (
                            <div
                              className={`rounded-lg border p-3 space-y-2.5 transition-colors ${
                                st.selected
                                  ? "border-primary/50 bg-background"
                                  : "border-border bg-muted/20 opacity-60"
                              }`}
                              key={u.assignmentId}
                            >
                              <div className="flex items-center justify-between">
                                <label
                                  className="flex cursor-pointer items-center gap-2 font-semibold text-sm"
                                  htmlFor={`chk-unit-${u.assignmentId}`}
                                >
                                  <Checkbox
                                    checked={st.selected}
                                    id={`chk-unit-${u.assignmentId}`}
                                    onCheckedChange={() => handleToggleUnit(u.assignmentId)}
                                  />
                                  <span>{t("orders.handoverDrawer.machineLabel", { index: uIdx + 1 })}</span>
                                </label>
                                <span className="font-mono text-muted-foreground text-[11px]">
                                  {t("orders.handoverDrawer.codePrefix", { id: u.assignmentId.slice(-8) })}
                                </span>
                              </div>

                              {st.selected && (
                                <div className="space-y-2.5 pt-2 border-t border-border/50">
                                  {/* Condition Choice */}
                                  <div className="flex items-center gap-4">
                                    <span className="font-semibold text-muted-foreground">
                                      {t("orders.handoverDrawer.conditionLabel")}
                                    </span>
                                    <RadioGroup
                                      className="flex items-center gap-3"
                                      onValueChange={(val) =>
                                        handleConditionChange(u.assignmentId, val as ConditionEnum)
                                      }
                                      value={st.condition}
                                    >
                                      <div className="flex items-center gap-1.5 cursor-pointer">
                                        <RadioGroupItem id={`norm-${u.assignmentId}`} value="NORMAL" />
                                        <label className="cursor-pointer font-medium text-emerald-700" htmlFor={`norm-${u.assignmentId}`}>
                                          {t("orders.handoverDrawer.conditionNormal")}
                                        </label>
                                      </div>
                                      <div className="flex items-center gap-1.5 cursor-pointer">
                                        <RadioGroupItem id={`dmg-${u.assignmentId}`} value="DAMAGED" />
                                        <label className="cursor-pointer font-medium text-rose-700" htmlFor={`dmg-${u.assignmentId}`}>
                                          {t("orders.handoverDrawer.conditionDamaged")}
                                        </label>
                                      </div>
                                    </RadioGroup>
                                  </div>

                                  {/* Note */}
                                  <div className="space-y-1">
                                    <label className="text-[11px] font-medium text-muted-foreground" htmlFor={`nt-${u.assignmentId}`}>
                                      {t("orders.handoverDrawer.unitNoteLabel")}
                                    </label>
                                    <Input
                                      id={`nt-${u.assignmentId}`}
                                      maxLength={500}
                                      onChange={(e) => handleUnitNoteChange(u.assignmentId, e.target.value)}
                                      placeholder={t("orders.handoverDrawer.unitNotePlaceholder")}
                                      value={st.note}
                                    />
                                  </div>

                                  {/* Photos via MediaAvatarUpload */}
                                  <div className="space-y-1.5">
                                    <span className="font-semibold text-foreground flex items-center gap-1 text-[11px]">
                                      <ImagePlus className="size-3 text-primary" />
                                      {t("orders.handoverDrawer.handoverPhotosLabel", { count: st.uploadedMedia.length })}{" "}
                                      <span className="text-red-500">*</span>
                                    </span>

                                    <div className="flex flex-wrap items-center gap-3">
                                      <MediaAvatarUpload
                                        accept="image/*"
                                        disabled={isSubmitting}
                                        mode="multiple"
                                        onChange={(_, upload) => {
                                          const uploads = Array.isArray(upload) ? upload : [upload];
                                          setUnitStates((prev) => {
                                            const current = prev[u.assignmentId]?.uploadedMedia ?? [];
                                            const newMedia = uploads.map((res) => ({
                                              mediaId: res.mediaId,
                                              previewUrl: res.previewUrl || `/api/v1/media/${encodeURIComponent(res.mediaId)}/content`,
                                            }));
                                            return {
                                              ...prev,
                                              [u.assignmentId]: {
                                                ...(prev[u.assignmentId] ?? { selected: true, condition: "NORMAL", note: "", uploadedMedia: [] }),
                                                uploadedMedia: [...current, ...newMedia].slice(0, 10),
                                              },
                                            };
                                          });
                                        }}
                                        size="md"
                                        uploadLabel={t("common.addPhoto")}
                                        variant="add"
                                      />

                                      {st.uploadedMedia.map((photo, pIdx) => (
                                        <div
                                          className="relative size-20 rounded-lg"
                                          key={photo.mediaId}
                                        >
                                          <div className="size-full overflow-hidden rounded-lg border border-border bg-background">
                                            <AvatarWithSkeleton
                                              alt={t("orders.handoverDrawer.photoAlt", { index: pIdx + 1 })}
                                              className="size-full rounded-lg"
                                              fallback={`${pIdx + 1}`}
                                              imageClassName="object-cover"
                                              src={photo.previewUrl}
                                            />
                                          </div>
                                          <button
                                            aria-label={t("common.deletePhotoAria", { index: pIdx + 1 })}
                                            className="absolute -right-2 -top-2 z-20 flex size-6 cursor-pointer items-center justify-center rounded-full bg-red-600 text-white shadow-md ring-2 ring-white hover:bg-red-700 transition-transform hover:scale-110"
                                            onClick={() => handleRemovePhoto(u.assignmentId, pIdx)}
                                            title={t("common.deleteThisPhoto")}
                                            type="button"
                                          >
                                            <X className="size-3.5 stroke-[2.5]" />
                                          </button>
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
                );
              })}
            </div>
          </div>
        </form>
      )}
    </FormDrawer>
  );
}
