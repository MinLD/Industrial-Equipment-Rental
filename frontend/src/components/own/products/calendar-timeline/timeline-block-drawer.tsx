"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { LoaderCircle, Plus, RefreshCw, Save } from "lucide-react";
import { useTranslations } from "next-intl";
import { FormDrawer } from "@/components/forms/form-drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CALENDAR_BLOCK_REASON_OPTIONS } from "@/config/inventory";
import { inventoryCalendarBlockFormSchema } from "@/lib/validations/inventory-product";
import type { ApiResult } from "@/services/api-error";
import { calendarSixMonthsAfter } from "@/utils/owner-calendar";
import {
  getTimelineAssetLabel,
  type TimelineEquipment,
  type TimelineBlockDraft,
  type TimelineBlockEvent,
} from "./timeline-model";

const SELECT_CLASS =
  "h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-primary disabled:opacity-60";

export function TimelineBlockDrawer({
  equipmentGroups,
  today,
  anchor,
  assetId,
  block,
  onClose,
  onSave,
  onReload,
}: {
  equipmentGroups: TimelineEquipment[];
  today: string;
  anchor: string;
  assetId?: string;
  block?: TimelineBlockEvent;
  onClose: () => void;
  onSave: (draft: TimelineBlockDraft) => Promise<ApiResult<unknown>>;
  onReload: () => Promise<void>;
}) {
  const t = useTranslations("own.products.timeline");
  const tBlock = useTranslations("own.products.assetCalendar");
  const id = useId();
  const [selectedAsset, setSelectedAsset] = useState(
    block?.assetId ?? assetId ?? "",
  );
  const [from, setFrom] = useState(
    block?.from ??
      (anchor < today || anchor > calendarSixMonthsAfter(today)
        ? today
        : anchor),
  );
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [stale, setStale] = useState(false);
  const lock = useRef(false);
  const maximumDate = calendarSixMonthsAfter(today);
  const minimumStart =
    block && block.from < today && block.to >= today ? block.from : today;
  const editable = !block || block.to >= today;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || stale || !editable) return;
    const values = new FormData(event.currentTarget);
    const parsed = inventoryCalendarBlockFormSchema.safeParse({
      startDate: values.get("startDate"),
      endDate: values.get("endDate"),
      reason: values.get("reason"),
      note: values.get("note"),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    lock.current = true;
    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      const result = await onSave({
        ...parsed.data,
        reason: parsed.data.reason as TimelineBlockDraft["reason"],
        note: parsed.data.note || null,
        assetId: selectedAsset,
      });
      if (!result.success) {
        setError(result.error.message);
        setStale(result.error.code === "STALE_INVENTORY_WRITE");
        const fields: Record<string, string> = {};
        for (const [field, messages] of Object.entries(
          result.error.fieldErrors,
        ))
          fields[field.replace(/^\$\./, "").toLowerCase()] =
            messages.join("\n");
        setFieldErrors(fields);
      }
    } catch {
      setError(t("saveError"));
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  function fieldError(field: string) {
    return fieldErrors[field.toLowerCase()];
  }
  function errorText(field: string) {
    return fieldError(field) ? (
      <p id={`${id}-${field}-error`} className="text-sm text-error">
        {fieldError(field)}
      </p>
    ) : null;
  }

  return (
    <FormDrawer
      className="detail-view sm:max-w-lg"
      description={t("blockDescription")}
      title={block ? t("editBlock") : tBlock("addBlock")}
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
      footer={
        <div className="flex w-full flex-wrap justify-end gap-2">
          <Button
            disabled={pending}
            onClick={onClose}
            size="sm"
            variant="secondary"
          >
            {t("cancel")}
          </Button>
          <Button
            disabled={pending || stale || !editable}
            form={id}
            size="sm"
            type="submit"
          >
            {pending ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : block ? (
              <Save className="size-4" />
            ) : (
              <Plus className="size-4" />
            )}
            {pending
              ? t("saving")
              : block
                ? t("saveBlock")
                : tBlock("form.createButton")}
          </Button>
        </div>
      }
    >
      <form
        id={id}
        className="space-y-5"
        onSubmit={(event) => void submit(event)}
      >
        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor={`${id}-asset`}>
            {t("selectAsset")} <span className="text-error">*</span>
          </label>
          <select
            id={`${id}-asset`}
            className={SELECT_CLASS}
            required
            disabled={pending || Boolean(block)}
            value={selectedAsset}
            onChange={(event) => setSelectedAsset(event.target.value)}
          >
            <option value="" disabled>
              {t("selectAssetPlaceholder")}
            </option>
            {equipmentGroups.map((equipment) => (
              <optgroup
                key={equipment.id}
                label={`${equipment.name} ${equipment.model}`}
              >
                {equipment.assets.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {getTimelineAssetLabel(asset, t("serialUnavailable"))}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor={`${id}-start`}>
              {tBlock("form.startDate")} <span className="text-error">*</span>
            </label>
            <Input
              id={`${id}-start`}
              name="startDate"
              type="date"
              required
              disabled={pending || !editable}
              min={minimumStart}
              max={maximumDate}
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              aria-invalid={Boolean(fieldError("startDate"))}
              aria-describedby={
                fieldError("startDate") ? `${id}-startDate-error` : undefined
              }
            />
            {errorText("startDate")}
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor={`${id}-end`}>
              {tBlock("form.endDate")} <span className="text-error">*</span>
            </label>
            <Input
              id={`${id}-end`}
              name="endDate"
              type="date"
              required
              disabled={pending || !editable}
              min={from}
              max={maximumDate}
              defaultValue={block?.to ?? from}
              aria-invalid={Boolean(fieldError("endDate"))}
              aria-describedby={
                fieldError("endDate") ? `${id}-endDate-error` : undefined
              }
            />
            {errorText("endDate")}
          </div>
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor={`${id}-reason`}>
            {tBlock("form.reasonLabel")} <span className="text-error">*</span>
          </label>
          <select
            id={`${id}-reason`}
            name="reason"
            className={SELECT_CLASS}
            required
            disabled={pending || !editable}
            defaultValue={block?.reason ?? ""}
            aria-invalid={Boolean(fieldError("reason"))}
          >
            <option value="" disabled>
              {tBlock("form.reasonPlaceholder")}
            </option>
            {CALENDAR_BLOCK_REASON_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {tBlock(`blockReasons.${option.value}`)}
              </option>
            ))}
          </select>
          {errorText("reason")}
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor={`${id}-note`}>
            {tBlock("form.noteLabel")}
          </label>
          <textarea
            id={`${id}-note`}
            name="note"
            rows={4}
            maxLength={500}
            disabled={pending || !editable}
            defaultValue={block?.note ?? ""}
            placeholder={tBlock("form.notePlaceholder")}
            className="min-h-28 w-full resize-y rounded-lg border border-slate-200 p-3 text-sm outline-none focus:border-primary disabled:opacity-60"
            aria-invalid={Boolean(fieldError("note"))}
          />
          {errorText("note")}
        </div>
        {!editable ? (
          <p className="text-sm text-muted-foreground">{t("endedBlock")}</p>
        ) : null}
        {error ? (
          <p className="text-sm text-error" role="alert">
            {error}
          </p>
        ) : null}
        {stale ? (
          <Button
            disabled={pending}
            type="button"
            variant="secondary"
            onClick={async () => {
              if (lock.current) return;
              lock.current = true;
              setPending(true);
              try {
                await onReload();
              } finally {
                lock.current = false;
                setPending(false);
              }
            }}
          >
            <RefreshCw className="size-4" />
            {t("reloadLatest")}
          </Button>
        ) : null}
      </form>
    </FormDrawer>
  );
}
