"use client";

import {
  AlertCircle,
  Clock,
  LoaderCircle,
  Package,
  RefreshCw,
  Save,
  Truck,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { ErrorState } from "@/components/error-state";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useWarehouseDeliveryPolicyController,
  type WarehouseDeliveryPolicyFormProps,
} from "@/hooks/use-warehouse-delivery-policy-controller";
import { cn } from "@/utils/cn";

const DAY_KEYS = [
  { day: 0, key: "warehouse.deliveryPolicy.days.sunday" as const },
  { day: 1, key: "warehouse.deliveryPolicy.days.monday" as const },
  { day: 2, key: "warehouse.deliveryPolicy.days.tuesday" as const },
  { day: 3, key: "warehouse.deliveryPolicy.days.wednesday" as const },
  { day: 4, key: "warehouse.deliveryPolicy.days.thursday" as const },
  { day: 5, key: "warehouse.deliveryPolicy.days.friday" as const },
  { day: 6, key: "warehouse.deliveryPolicy.days.saturday" as const },
];

export function WarehouseDeliveryPolicyForm(props: WarehouseDeliveryPolicyFormProps) {
  const t = useTranslations("own");
  const {
    errors,
    register,
    setValue,
    closedDays,
    isPickupEnabled,
    isLoading,
    loadError,
    isSubmitting,
    saveError,
    hasConflict,
    reload,
    submit,
    toggleClosedDay,
  } = useWarehouseDeliveryPolicyController(props);

  if (isLoading) {
    return (
      <div className="space-y-4 rounded-lg border border-border p-5">
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (loadError) {
    return (
      <ErrorState
        action={
          <Button onClick={() => void reload()} size="sm" type="button" variant="secondary">
            <RefreshCw className="size-4" /> {t("common.retry")}
          </Button>
        }
        description={loadError}
        title={t("warehouse.deliveryPolicy.loadErrorTitle")}
      />
    );
  }

  return (
    <div className="space-y-6 rounded-lg border border-border bg-background p-5 shadow-sm md:p-6">
      <header className="border-b border-border pb-4">
        <div className="flex items-center gap-2">
          <Truck className="size-5 text-primary" />
          <h2 className="text-lg font-semibold text-foreground">
            {t("warehouse.deliveryPolicy.title")}
          </h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("warehouse.deliveryPolicy.description")}
        </p>
      </header>

      <form
        className="space-y-6"
        data-testid="warehouse-delivery-policy-form"
        onSubmit={submit}
      >
        {/* Nhận tại kho (Pickup) */}
        <section className="space-y-3 rounded-md border border-border/80 bg-background p-4">
          <div className="flex items-start gap-3">
            <Checkbox
              checked={isPickupEnabled}
              id="isPickupEnabled"
              disabled={isSubmitting}
              onCheckedChange={(checked) => setValue("isPickupEnabled", checked === true, { shouldDirty: true })}
            />
            <div className="space-y-1">
              <label
                className="cursor-pointer text-sm font-semibold text-foreground flex items-center gap-1.5"
                htmlFor="isPickupEnabled"
              >
                <Package className="size-4 text-primary" />
                {t("warehouse.deliveryPolicy.pickupLabel")}
              </label>
              <p className="text-xs text-muted-foreground">
                {t("warehouse.deliveryPolicy.pickupDescription")}
              </p>
            </div>
          </div>
        </section>

        {/* Khung giờ phục vụ (Operating Hours) */}
        <section className="space-y-4 rounded-md border border-border/80 bg-background p-4">
          <div className="flex items-center gap-2">
            <Clock className="size-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">
              {t("warehouse.deliveryPolicy.hoursTitle")}
            </h3>
          </div>
          <p className="text-xs text-muted-foreground">
            {t("warehouse.deliveryPolicy.hoursDescription")}
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              disabled={isSubmitting}
              error={errors.operatingHours?.openTime?.message}
              id="openTime"
              label={t("warehouse.deliveryPolicy.openTimeLabel")}
              placeholder="08:00"
              required
              type="time"
              {...register("operatingHours.openTime")}
            />
            <TextField
              disabled={isSubmitting}
              error={errors.operatingHours?.closeTime?.message}
              id="closeTime"
              label={t("warehouse.deliveryPolicy.closeTimeLabel")}
              placeholder="18:00"
              required
              type="time"
              {...register("operatingHours.closeTime")}
            />
          </div>
          {errors.operatingHours?.closedDays?.message && (
            <p className="text-xs text-error" role="alert">{errors.operatingHours.closedDays.message}</p>
          )}

          <div className="space-y-2 pt-2">
            <span className="text-xs font-medium text-foreground">
              {t("warehouse.deliveryPolicy.closedDaysLabel")}
            </span>
            <div className="flex flex-wrap gap-2.5">
              {DAY_KEYS.map(({ day, key }) => {
                const label = t(key);
                const isClosed = closedDays.includes(day);
                return (
                  <button
                    aria-checked={isClosed}
                    aria-label={t("warehouse.deliveryPolicy.closedDayAria", { day: label })}
                    className={cn("relative flex cursor-pointer items-center gap-2 rounded border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60",
                      isClosed
                        ? "border-primary bg-primary/10 font-semibold text-primary"
                        : "border-border bg-background text-muted-foreground hover:bg-hover-accent",
                    )}
                    disabled={isSubmitting}
                    key={day}
                    onClick={() => toggleClosedDay(day)}
                    role="checkbox"
                    type="button"
                  >
                    <span>{label}</span>
                    {isClosed ? (
                      <span className="text-[10px] font-bold">
                        {t("warehouse.deliveryPolicy.closedBadge")}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Vùng giao / thu hồi và biểu phí (Delivery Zones) */}


        {saveError && (
          <div
            className="flex items-center gap-2 rounded-md border border-error/30 bg-error/10 p-3 text-xs text-error"
            role="alert"
          >
            <AlertCircle className="size-4 shrink-0" />
            <div className="flex-1">
              <p className="font-semibold">{saveError}</p>
              {hasConflict && (
                <Button
                  className="mt-2"
                  onClick={() => void reload()}
                  size="sm"
                  type="button"
                  variant="secondary"
                >
                  <RefreshCw className="size-3.5" /> {t("warehouse.deliveryPolicy.reloadLatest")}
                </Button>
              )}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-3 border-t border-border pt-4">
          <Button disabled={isSubmitting} type="submit">
            {isSubmitting ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            {isSubmitting
              ? t("warehouse.deliveryPolicy.submitting")
              : t("warehouse.deliveryPolicy.submit")}
          </Button>
        </div>
      </form>
    </div>
  );
}
