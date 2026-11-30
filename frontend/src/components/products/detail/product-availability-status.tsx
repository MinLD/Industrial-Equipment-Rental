"use client";

import { CheckCircle2, CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { EquipmentAvailabilityCheckResponse } from "@/types/inventory";
import { cn } from "@/utils/cn";

export function ProductAvailabilityStatus({
  availability,
  isChecking,
  isError,
  onRetry,
}: {
  availability: EquipmentAvailabilityCheckResponse | null;
  isChecking: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  const t = useTranslations("products.detail.availability");
  const tCommon = useTranslations("products.common");
  return (
    <div aria-busy={isChecking} className="mt-4 text-xs" role="status">
      {isChecking ? (
        <div className="space-y-2">
          <p className="text-muted-foreground">{t("checking")}</p>
          <Skeleton aria-hidden="true" className="h-3 w-4/5" />
        </div>
      ) : isError ? (
        <div className="flex items-start gap-2">
          <CircleAlert
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-error"
          />
          <div>
            <p className="font-medium text-error">{t("error")}</p>
            <Button
              className="mt-2 h-7 px-2 text-xs"
              onClick={onRetry}
              size="sm"
              variant="secondary"
            >
              {tCommon("retry")}
            </Button>
          </div>
        </div>
      ) : availability ? (
        <div className="flex items-start gap-2">
          {availability.isAvailable ? (
            <CheckCircle2
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-green-600"
            />
          ) : (
            <CircleAlert
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-amber-600"
            />
          )}
          <div>
            <p
              className={cn(
                "font-medium",
                availability.isAvailable ? "text-green-700" : "text-amber-700",
              )}
            >
              {availability.isAvailable
                ? t("availableTitle", {
                    requested: availability.requestedQuantity,
                  })
                : t("unavailableTitle")}
            </p>
            <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
              {availability.isAvailable
                ? t("availableDescription", {
                    available: availability.availableQuantity,
                  })
                : t("unavailableDescription", {
                    requested: availability.requestedQuantity,
                    available: availability.availableQuantity,
                  })}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
