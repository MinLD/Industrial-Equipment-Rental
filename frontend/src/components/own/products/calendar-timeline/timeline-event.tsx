"use client";

import { memo } from "react";
import { ArrowUpRight, Ban, CalendarDays, Check, Clock } from "lucide-react";
import { Popover } from "radix-ui";
import { useLocale, useTranslations } from "next-intl";
import { getCalendarBlockReasonLabel } from "@/config/inventory";
import { cn } from "@/utils/cn";
import { Button } from "@/components/ui/button";
import { EquipmentThumbnail } from "./equipment-thumbnail";
import {
  getTimelineAssetLabel,
  type TimelineEvent,
  type TimelineEquipment,
  type TimelineAsset,
  type TimelineStatus,
} from "./timeline-model";
import { formatTimelineDate } from "./timeline-dates";
import { useTimelinePopover } from "./timeline-popover";

export const TIMELINE_EVENT_CLASSES: Record<
  Exclude<TimelineStatus, "available">,
  string
> = {
  rented:
    "border-orange-200 bg-orange-100/80 text-orange-900 hover:bg-orange-200/70",
  unavailable:
    "border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200",
  blocked:
    "border-slate-200 bg-[repeating-linear-gradient(135deg,#f8fafc,#f8fafc_4px,#e9edf2_4px,#e9edf2_5px)] text-slate-600",
};

export function TimelineStatusIcon({
  status,
  className,
}: {
  status: TimelineStatus;
  className?: string;
}) {
  const Icon =
    status === "rented"
      ? CalendarDays
      : status === "blocked"
        ? Ban
        : status === "unavailable"
          ? Clock
          : Check;
  return (
    <Icon aria-hidden="true" className={cn("size-4 shrink-0", className)} />
  );
}

export const TimelineEventBar = memo(function TimelineEventBar({
  event,
  equipment,
  asset,
  left,
  width,
  onViewDetails,
}: {
  event: TimelineEvent;
  equipment: TimelineEquipment;
  asset: TimelineAsset;
  left: number;
  width: number;
  onViewDetails: (event: TimelineEvent) => void;
}) {
  const t = useTranslations("own.products.timeline");
  const locale = useLocale();
  const { open, onOpenChange } = useTimelinePopover(
    `${event.assetId}:${event.id}`,
  );
  const assetLabel = getTimelineAssetLabel(asset, t("serialUnavailable"));
  const label =
    event.kind === "blocked"
      ? getCalendarBlockReasonLabel(event.reason, locale)
      : event.reference ||
        t(event.kind === "unavailable" ? "status.unavailable" : "unknownOrder");
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>
        <button
          aria-label={`${t(`status.${event.kind}`)} · ${label} · ${assetLabel}`}
          className={cn(
            "absolute top-1/2 z-10 flex h-7 min-w-0 -translate-y-1/2 cursor-pointer items-center gap-1.5 overflow-hidden rounded-md border px-2 text-left text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
            TIMELINE_EVENT_CLASSES[event.kind],
          )}
          data-event-id={event.id}
          onMouseEnter={() => onOpenChange(true)}
          onClick={(event) => {
            event.preventDefault();
            onOpenChange(true);
          }}
          style={{
            left: `calc(${left}% + 4px)`,
            width: `calc(${width}% - 8px)`,
          }}
          type="button"
        >
          <TimelineStatusIcon status={event.kind} />
          <span className="truncate">
            {event.kind === "rented" ? `${t("event.rented")}: ${label}` : label}
          </span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label={`${equipment.name} · ${assetLabel}`}
          className="z-50 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-800 shadow-xl outline-none"
          collisionPadding={12}
          onOpenAutoFocus={(event) => event.preventDefault()}
          side="bottom"
          align="start"
          sideOffset={7}
        >
          <div className="mb-4 flex items-center gap-3">
            <EquipmentThumbnail
              src={equipment.thumbnailUrl}
              name={equipment.name}
            />
            <div className="min-w-0">
              <p className="font-semibold">{equipment.name}</p>
              <p className="mt-0.5 truncate text-slate-500" title={assetLabel}>
                {equipment.model} · {assetLabel}
              </p>
            </div>
          </div>
          <div className="space-y-2.5 leading-5">
            <p className="flex items-center gap-2">
              <TimelineStatusIcon
                status={event.kind}
                className={
                  event.kind === "rented" ? "text-primary" : "text-slate-500"
                }
              />
              <span className="font-medium">
                {t(`status.${event.kind}`)} · {label}
              </span>
            </p>
            <p className="flex items-start gap-2">
              <Clock className="mt-0.5 size-4 shrink-0 text-slate-400" />
              <span>
                {formatTimelineDate(event.from, locale)} –{" "}
                {event.to
                  ? formatTimelineDate(event.to, locale, {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                    })
                  : t("openEnded")}
              </span>
            </p>
            {event.note ? (
              <p className="line-clamp-2 text-slate-500">{event.note}</p>
            ) : null}
          </div>
          <Button
            className="mt-4 w-full"
            onClick={() => {
              onOpenChange(false);
              onViewDetails(event);
            }}
            size="sm"
            variant="secondary"
          >
            {t("viewDetails")}
            <ArrowUpRight className="size-4" />
          </Button>
          <Popover.Arrow className="fill-white" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
});
