"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { DataTableState } from "@/components/data-table";
import { TextField } from "@/components/forms/text-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { ResourcePanel } from "@/components/layout/resource-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CALENDAR_BLOCK_REASON_OPTIONS } from "@/config/inventory";
import { useApiResource } from "@/hooks/use-api-resource";
import {
  inventoryCalendarBlockFormSchema,
  type InventoryCalendarBlockFormValues,
} from "@/lib/validations/inventory-product";
import type { ApiResult } from "@/services/api-error";
import type {
  CalendarBlockReason,
  InventoryAssetCalendarEntry,
  InventoryCalendarBlock,
} from "@/types/inventory";
import { formatCalendarDate, getTodayDate } from "@/utils/calendar";
import { formatEquipmentListingDate } from "@/utils/inventory";
import type { ProductPageActions } from "./product-management-types";

export function ProductAssetCalendarPanel({
  assetId,
  actions,
  onChanged,
  onBusyChange,
}: {
  assetId: string;
  actions: Pick<
    ProductPageActions,
    "fetchAssetCalendar" | "createCalendarBlock" | "deleteCalendarBlock"
  >;
  onChanged: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const t = useTranslations("own");
  const locale = useLocale();
  const requestCalendar = useCallback(
    () => actions.fetchAssetCalendar(assetId),
    [actions, assetId],
  );
  const calendar = useApiResource(requestCalendar);
  const [isCreating, setIsCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] =
    useState<InventoryAssetCalendarEntry | null>(null);
  const [pending, setPending] = useState<"create" | "delete" | null>(null);
  const mutationRef = useRef(false);

  function getEntryLabel(type: string) {
    const normalized = type?.trim().toLowerCase();
    switch (normalized) {
      case "hold":
        return t("products.assetCalendar.entryTypes.hold");
      case "allocation":
        return t("products.assetCalendar.entryTypes.allocation");
      case "booking":
        return t("products.assetCalendar.entryTypes.booking");
      case "rental":
        return t("products.assetCalendar.entryTypes.rental");
      case "block":
        return t("products.assetCalendar.entryTypes.block");
      case "calendarblock":
        return t("products.assetCalendar.entryTypes.calendarblock");
      default:
        return type || t("products.assetCalendar.entryTypes.default");
    }
  }

  function getReasonLabel(reason: string) {
    const normalizedReason = reason.trim().toLowerCase();
    const matched = CALENDAR_BLOCK_REASON_OPTIONS.find(
      (option) =>
        option.code === normalizedReason ||
        option.value.toLowerCase() === normalizedReason,
    );
    if (!matched) return reason;
    return t(`products.assetCalendar.blockReasons.${matched.value}`);
  }

  async function createBlock(values: InventoryCalendarBlockFormValues) {
    if (mutationRef.current) return;
    mutationRef.current = true;
    setPending("create");
    onBusyChange(true);
    try {
      const result = await actions.createCalendarBlock(assetId, {
        startDate: values.startDate,
        endDate: values.endDate,
        reason: values.reason as CalendarBlockReason,
        note: values.note || null,
      });
      if (result.success) {
        setIsCreating(false);
        toast.success(t("products.assetCalendar.toast.added"));
        onChanged();
        void calendar.refresh();
      } else toast.error(result.error.message);
      return result;
    } finally {
      mutationRef.current = false;
      setPending(null);
      onBusyChange(false);
    }
  }

  async function deleteBlock() {
    if (mutationRef.current || !deleteTarget || !isBlock(deleteTarget.type))
      return;
    mutationRef.current = true;
    setPending("delete");
    onBusyChange(true);
    try {
      const result = await actions.deleteCalendarBlock(
        assetId,
        deleteTarget.id,
      );
      if (result.success) {
        setDeleteTarget(null);
        toast.success(t("products.assetCalendar.toast.deleted"));
        onChanged();
        void calendar.refresh();
      } else toast.error(result.error.message);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("products.assetCalendar.toast.deleteError"),
      );
    } finally {
      mutationRef.current = false;
      setPending(null);
      onBusyChange(false);
    }
  }

  const disabled = Boolean(pending) || calendar.isLoading;
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">
          {t("products.assetCalendar.title")}
        </h2>
        <Button
          disabled={disabled || isCreating}
          onClick={() => setIsCreating(true)}
          size="sm"
          type="button"
          variant="secondary"
        >
          <Plus className="size-4" /> {t("products.assetCalendar.addBlock")}
        </Button>
      </div>
      {isCreating ? (
        <CalendarBlockForm
          isSubmitting={pending === "create"}
          onCancel={() => setIsCreating(false)}
          onSubmit={createBlock}
        />
      ) : null}
      <ResourcePanel
        error={calendar.error}
        isLoading={calendar.isLoading && !calendar.data}
        onRetry={() => void calendar.refresh()}
      >
        {calendar.data ? (
          <p className="text-xs text-muted-foreground">
            {t("products.assetCalendar.rangeText", {
              startDate: formatCalendarDate(calendar.data.startDate, locale),
              endDate: formatCalendarDate(calendar.data.endDate, locale),
            })}
          </p>
        ) : null}
        {calendar.data?.entries?.length ? (
          <div className="space-y-3">
            {[...calendar.data.entries]
              .sort((a, b) => a.startDate.localeCompare(b.startDate))
              .map((entry) => (
                <article
                  className="min-w-0 space-y-2 rounded border border-border p-4"
                  key={entry.id}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold">
                      {formatCalendarDate(entry.startDate, locale)} –{" "}
                      {formatCalendarDate(entry.endDate, locale)}
                    </p>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={isBlock(entry.type) ? "warning" : "muted"}
                      >
                        {getEntryLabel(entry.type)}
                      </Badge>
                      {isBlock(entry.type) ? (
                        <Button
                          aria-label={t("products.assetCalendar.deleteBlockAria")}
                          title={t("products.assetCalendar.deleteBlockAria")}
                          disabled={disabled}
                          onClick={() => setDeleteTarget(entry)}
                          size="icon"
                          type="button"
                          variant="default"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                  {entry.reason ? (
                    <p className="break-words text-xs text-muted-foreground">
                      {getReasonLabel(entry.reason)}
                    </p>
                  ) : null}
                  {entry.note ? (
                    <p className="whitespace-pre-line break-words text-sm">
                      {entry.note}
                    </p>
                  ) : null}
                  {entry.holdExpiresAt ? (
                    <p className="text-xs text-muted-foreground">
                      {t("products.assetCalendar.holdExpiresAt", {
                        date: formatEquipmentListingDate(
                          entry.holdExpiresAt,
                          locale,
                        ),
                      })}
                    </p>
                  ) : null}
                </article>
              ))}
          </div>
        ) : (
          <div className="grid place-items-center">
            <DataTableState message={t("products.assetCalendar.empty")} />
          </div>
        )}
      </ResourcePanel>
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !mutationRef.current) setDeleteTarget(null);
        }}
        title={t("products.assetCalendar.deleteDialog.title")}
        description={
          deleteTarget
            ? t("products.assetCalendar.deleteDialog.description", {
                startDate: formatCalendarDate(deleteTarget.startDate, locale),
                endDate: formatCalendarDate(deleteTarget.endDate, locale),
              })
            : ""
        }
        confirmLabel={t("products.assetCalendar.deleteDialog.confirm")}
        submittingLabel={t("products.assetCalendar.deleteDialog.submitting")}
        isSubmitting={pending === "delete"}
        onConfirm={() => void deleteBlock()}
        variant="danger"
        icon={<Trash2 className="size-5" />}
      />
    </section>
  );
}

function CalendarBlockForm({
  isSubmitting,
  onCancel,
  onSubmit,
}: {
  isSubmitting: boolean;
  onCancel: () => void;
  onSubmit: (
    values: InventoryCalendarBlockFormValues,
  ) => Promise<ApiResult<InventoryCalendarBlock> | undefined>;
}) {
  const t = useTranslations("own");
  const form = useForm<InventoryCalendarBlockFormValues>({
    defaultValues: {
      startDate: getTodayDate(),
      endDate: getTodayDate(),
      reason: "",
      note: "",
    },
    resolver: zodResolver(inventoryCalendarBlockFormSchema),
  });
  const startDate = useWatch({ control: form.control, name: "startDate" });
  async function submit(values: InventoryCalendarBlockFormValues) {
    if (isSubmitting) return;
    form.clearErrors();
    try {
      const result = await onSubmit(values);
      if (result && !result.success) {
        form.setError("root.server", { message: result.error.message });
        for (const [path, messages] of Object.entries(
          result.error.fieldErrors,
        )) {
          const key = path.replace(/^\$\./, "").toLowerCase();
          const field = (
            ["startDate", "endDate", "reason", "note"] as const
          ).find((name) => name.toLowerCase() === key);
          if (field) form.setError(field, { message: messages.join("\n") });
        }
      }
    } catch (error) {
      form.setError("root.server", {
        message:
          error instanceof Error
            ? error.message
            : t("products.assetCalendar.form.createError"),
      });
    }
  }
  return (
    <form
      className="space-y-4 rounded border border-border p-4"
      noValidate
      onSubmit={form.handleSubmit(submit)}
    >
      <h3 className="text-sm font-semibold">
        {t("products.assetCalendar.form.title")}
      </h3>
      {form.formState.errors.root?.server?.message ? (
        <p
          className="whitespace-pre-line break-words text-sm text-error"
          role="alert"
        >
          {form.formState.errors.root.server.message}
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          {...form.register("startDate")}
          id="own-block-start"
          label={t("products.assetCalendar.form.startDate")}
          type="date"
          required
          disabled={isSubmitting}
          error={form.formState.errors.startDate?.message}
        />
        <TextField
          {...form.register("endDate")}
          id="own-block-end"
          label={t("products.assetCalendar.form.endDate")}
          type="date"
          min={startDate || undefined}
          required
          disabled={isSubmitting}
          error={form.formState.errors.endDate?.message}
        />
      </div>
      <div className="space-y-1.5">
        <label
          className="block text-xs font-semibold uppercase text-foreground"
          htmlFor="own-block-reason"
        >
          {t("products.assetCalendar.form.reasonLabel")}
          <span className="ml-1 text-error">*</span>
        </label>
        <select
          {...form.register("reason")}
          aria-describedby={
            form.formState.errors.reason ? "own-block-reason-error" : undefined
          }
          aria-invalid={Boolean(form.formState.errors.reason)}
          className="h-10 w-full rounded border border-input bg-background px-3 text-base text-foreground outline-none focus:border-primary disabled:cursor-not-allowed disabled:opacity-60 md:text-sm"
          disabled={isSubmitting}
          id="own-block-reason"
          required
        >
          <option value="" disabled>
            {t("products.assetCalendar.form.reasonPlaceholder")}
          </option>
          {CALENDAR_BLOCK_REASON_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {t(`products.assetCalendar.blockReasons.${option.value}`)}
            </option>
          ))}
        </select>
        {form.formState.errors.reason?.message ? (
          <p
            className="text-xs font-medium text-error"
            id="own-block-reason-error"
          >
            {form.formState.errors.reason.message}
          </p>
        ) : null}
      </div>
      <TextareaField
        {...form.register("note")}
        id="own-block-note"
        label={t("products.assetCalendar.form.noteLabel")}
        placeholder={t("products.assetCalendar.form.notePlaceholder")}
        disabled={isSubmitting}
        error={form.formState.errors.note?.message}
      />
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          disabled={isSubmitting}
          onClick={onCancel}
          size="sm"
          type="button"
          variant="secondary"
        >
          {t("common.cancel")}
        </Button>
        <Button disabled={isSubmitting} size="sm" type="submit">
          {isSubmitting ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <Plus className="size-4" />
          )}
          {isSubmitting
            ? t("products.assetCalendar.form.creating")
            : t("products.assetCalendar.form.createButton")}
        </Button>
      </div>
    </form>
  );
}

function isBlock(type: string) {
  return ["block", "calendarblock"].includes(type?.trim().toLowerCase());
}
