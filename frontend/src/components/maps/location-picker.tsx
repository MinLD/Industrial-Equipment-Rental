"use client";

import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";
import type { LocationPickerProps } from "@/types/map";
import { cn } from "@/utils/cn";

function LocationPickerLoading() {
  const t = useTranslations("common.map");
  return (
    <div aria-label={t("loadingMap")} className="h-full w-full" role="status">
      <Skeleton className="h-full w-full rounded-none" />
      <span className="sr-only">{t("loadingMapEllipsis")}</span>
    </div>
  );
}

// Leaflet reads window/document on import, so only load it in the browser.
const LocationPickerMap = dynamic(() => import("./location-picker-map"), {
  ssr: false,
  loading: () => <LocationPickerLoading />,
});

export function LocationPicker({
  className,
  ariaLabel,
  ...props
}: LocationPickerProps) {
  const t = useTranslations("common.map");
  return (
    <div
      aria-label={ariaLabel ?? t("pickLocationAriaLabel")}
      className={cn(
        "relative isolate z-0 h-80 w-full overflow-hidden rounded-lg border border-border bg-muted/30",
        className,
      )}
      role="region"
    >
      <LocationPickerMap {...props} />
    </div>
  );
}
