"use client";

import {
  Fragment,
  memo,
  useMemo,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Box, ChevronDown, ChevronsUpDown, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { OwnerCalendarResponse } from "@/lib/validations/owner-calendar";
import { cn } from "@/utils/cn";
import { EquipmentThumbnail } from "./equipment-thumbnail";
import { TimelinePopoverProvider } from "./timeline-popover";
import { TimelineEventBar, TimelineStatusIcon } from "./timeline-event";
import {
  getAssetTimelineStatus,
  getTimelineAssetLabel,
  type TimelineEvent,
  type TimelineEquipment,
} from "./timeline-model";
import {
  addTimelineDays,
  formatTimelineDate,
  timelineDayDifference,
  type TimelineMode,
  type TimelineScale,
} from "./timeline-dates";

function eventPlacement(
  event: TimelineEvent,
  start: string,
  end: string,
  count: number,
) {
  if (event.from > end || (event.to !== null && event.to < start)) return null;
  const first = Math.max(0, timelineDayDifference(start, event.from));
  const last =
    event.to === null
      ? count
      : Math.min(count, timelineDayDifference(start, event.to) + 1);
  return { left: (first / count) * 100, width: ((last - first) / count) * 100 };
}

type Props = {
  equipmentGroups: TimelineEquipment[];
  events: TimelineEvent[];
  days: OwnerCalendarResponse["days"];
  from: string;
  to: string;
  anchor: string;
  initialToday: string;
  totalCount: number;
  scale: TimelineScale;
  mode: TimelineMode;
  collapsed: ReadonlySet<string>;
  inert: boolean;
  onToggleGroup: (id: string) => void;
  onToggleAll: () => void;
  onBlockAsset: (id: string) => void;
  onSelectDate: (date: string, drillDown?: boolean) => void;
  onViewEvent: (event: TimelineEvent) => void;
};

export const TimelineGrid = memo(function TimelineGrid({
  equipmentGroups,
  events,
  days,
  from,
  to,
  anchor,
  initialToday,
  totalCount,
  scale,
  mode,
  collapsed,
  inert,
  onToggleGroup,
  onToggleAll,
  onBlockAsset,
  onSelectDate,
  onViewEvent,
}: Props) {
  const t = useTranslations("own.products.timeline");
  const locale = useLocale();
  const range = useMemo(
    () => ({
      start: from,
      end: to,
      dates: Array.from(
        { length: timelineDayDifference(from, to) + 1 },
        (_, index) => addTimelineDays(from, index),
      ),
    }),
    [from, to],
  );
  const columns = useMemo(
    () =>
      range.dates.map((date) => ({
        date,
        label:
          scale === "day"
            ? t("fullDay")
            : formatTimelineDate(date, locale, { day: "2-digit" }),
        weekday: formatTimelineDate(date, locale, { weekday: "short" }),
        weekLabel: formatTimelineDate(date, locale),
      })),
    [range.dates, scale, t, locale],
  );
  const eventsByAsset = useMemo(() => {
    const index = new Map<string, TimelineEvent[]>();
    for (const event of events) {
      const entries = index.get(event.assetId) ?? [];
      entries.push(event);
      index.set(event.assetId, entries);
    }
    return index;
  }, [events]);
  const daysByDate = useMemo(
    () => new Map(days.map((day) => [day.date, day.counts])),
    [days],
  );
  const expanded = useMemo(
    () =>
      new Set(
        equipmentGroups
          .filter((equipment) => !collapsed.has(equipment.id))
          .map((equipment) => equipment.id),
      ),
    [equipmentGroups, collapsed],
  );
  const filteredGroups =
    mode === "model"
      ? equipmentGroups
      : equipmentGroups.filter((equipment) => equipment.assets.length > 0);
  const minimumWidth = `calc(var(--timeline-asset-width) + ${columns.length * (scale === "month" ? 44 : 80)}px)`;
  const rowStyle: CSSProperties = {
    gridTemplateColumns: "var(--timeline-asset-width) minmax(0, 1fr)",
  };
  const todayIndex =
    scale !== "day" && range.dates.includes(initialToday)
      ? ((range.dates.indexOf(initialToday) + 0.5) / range.dates.length) * 100
      : -1;

  const trackBackground = useMemo<CSSProperties>(() => {
    const images = [
      "linear-gradient(to right, transparent calc(100% - 1px), #edf0f4 calc(100% - 1px))",
    ];
    const sizes = [`${100 / columns.length}% 100%`];
    if (scale !== "day") {
      const stops = ["transparent 0%"];
      range.dates.forEach((date, index) => {
        if (![0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay())) return;
        const left = `${(index / columns.length) * 100}%`;
        const right = `${((index + 1) / columns.length) * 100}%`;
        stops.push(
          `transparent ${left}`,
          `rgb(248 250 252 / .6) ${left}`,
          `rgb(248 250 252 / .6) ${right}`,
          `transparent ${right}`,
        );
      });
      stops.push("transparent 100%");
      images.unshift(`linear-gradient(to right, ${stops.join(", ")})`);
      sizes.unshift("100% 100%");
    }
    if (todayIndex >= 0) {
      const position = `${todayIndex}%`;
      images.unshift(
        `linear-gradient(to right, transparent calc(${position} - .5px), rgb(251 146 60 / .8) calc(${position} - .5px), rgb(251 146 60 / .8) calc(${position} + .5px), transparent calc(${position} + .5px))`,
      );
      sizes.unshift("100% 100%");
    }
    return {
      backgroundImage: images.join(", "),
      backgroundSize: sizes.join(", "),
    };
  }, [columns.length, scale, range.dates, todayIndex]);

  function renderTrack(children?: ReactNode, muted = false) {
    return (
      <div
        className={cn(
          "relative min-w-0",
          muted ? "bg-slate-50/70" : "bg-white",
        )}
        style={trackBackground}
      >
        {children}
      </div>
    );
  }
  function renderAvailabilityCells(equipment?: TimelineEquipment) {
    return (
      <div
        className="relative z-[3] grid h-full"
        style={{
          gridTemplateColumns: `repeat(${range.dates.length}, minmax(0, 1fr))`,
        }}
      >
        {range.dates.map((date) => {
          const day = daysByDate.get(date);
          const available = equipment
            ? equipment.pageComplete
              ? equipment.assets.filter(
                  (asset) =>
                    getAssetTimelineStatus(
                      asset,
                      date,
                      eventsByAsset.get(asset.id) ?? [],
                    ) === "available",
                ).length
              : undefined
            : day?.available;
          const total = equipment ? equipment.matchedCount : (day?.total ?? 0);
          return (
            <button
              className="group flex min-w-0 cursor-pointer flex-col items-center justify-center gap-1 px-1 text-sm hover:bg-slate-100/80"
              key={date}
              title={
                available === undefined
                  ? t("groupAggregateMissing")
                  : t("readyCount", { count: available, total })
              }
              onClick={() => onSelectDate(date, true)}
              type="button"
            >
              <span
                className={cn(
                  "font-semibold tabular-nums",
                  available ? "text-slate-700" : "text-primary",
                )}
              >
                {available === undefined ? "—" : `${available}/${total}`}
              </span>
              <span className="block h-1 w-10 overflow-hidden rounded-full bg-slate-200">
                <span
                  className="block h-full rounded-full bg-orange-400"
                  style={{
                    width: `${available === undefined || !total ? 0 : ((total - available) / total) * 100}%`,
                  }}
                />
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <TimelinePopoverProvider scope={`${from}:${to}:${anchor}:${mode}`}>
      <div inert={inert || undefined} style={{ minWidth: minimumWidth }}>
        <div
          className="sticky top-0 z-30 grid h-14 border-b border-slate-200 bg-slate-50"
          style={rowStyle}
        >
          <div className="sticky left-0 z-40 flex items-center justify-between gap-2 border-r border-slate-200 bg-slate-50 px-3.5 font-semibold">
            <span>
              {mode === "overview" ? t("overviewTitle") : t("equipmentColumn")}
            </span>
            {mode === "equipment" ? (
              <button
                aria-label={expanded.size ? t("collapseAll") : t("expandAll")}
                className="grid size-7 cursor-pointer place-items-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                onClick={onToggleAll}
                type="button"
              >
                <ChevronsUpDown className="size-4" />
              </button>
            ) : null}
          </div>
          <div
            className="grid min-w-0"
            style={{
              gridTemplateColumns: `repeat(${columns.length}, minmax(0,1fr))`,
            }}
          >
            {columns.map((column, index) => (
              <div
                className={cn(
                  "relative flex flex-col items-center justify-center gap-0.5 border-r border-slate-200/80 text-sm last:border-r-0",
                  scale !== "day" && column.date === initialToday
                    ? "text-primary"
                    : "text-slate-500",
                )}
                key={`${column.date}-${index}`}
              >
                {scale === "day" ? (
                  <span className="font-medium">{column.label}</span>
                ) : (
                  <>
                    <span className="font-medium">{column.weekday}</span>
                    <span
                      className={cn(
                        "tabular-nums",
                        column.date === initialToday
                          ? "font-semibold"
                          : "text-slate-700",
                      )}
                    >
                      {scale === "week" ? column.weekLabel : column.label}
                    </span>
                  </>
                )}
                {scale !== "day" && column.date === initialToday ? (
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-1 z-10 size-2 rounded-full bg-primary"
                  />
                ) : null}
              </div>
            ))}
          </div>
        </div>
        {mode === "overview" ? (
          <>
            <div
              className="grid min-h-14 border-b border-slate-100"
              style={rowStyle}
            >
              <div className="sticky left-0 z-20 flex items-center gap-2 border-r border-slate-200 bg-white px-4 font-semibold">
                <Box className="size-4 text-slate-400" />
                {t("units", { count: totalCount })}
              </div>
              {renderTrack(renderAvailabilityCells(), true)}
            </div>
            {(["available", "rental", "blocked", "unavailable"] as const).map(
              (kind) => (
                <div
                  className="grid h-16 border-b border-slate-100 last:border-0"
                  key={kind}
                  style={rowStyle}
                >
                  <div className="sticky left-0 z-20 flex items-center border-r border-slate-200 bg-white px-4 text-sm text-slate-600">
                    {t(
                      kind === "available"
                        ? "totalAvailable"
                        : kind === "rental"
                          ? "totalOccupied"
                          : kind === "blocked"
                            ? "totalUnavailable"
                            : "totalTechnicalUnavailable",
                    )}
                  </div>
                  {renderTrack(
                    <div
                      className="relative z-[3] grid h-full"
                      style={{
                        gridTemplateColumns: `repeat(${range.dates.length}, minmax(0,1fr))`,
                      }}
                    >
                      {range.dates.map((date) => {
                        const count = daysByDate.get(date)?.[kind];
                        return (
                          <button
                            className="cursor-pointer text-base font-semibold tabular-nums text-slate-700 hover:bg-slate-50"
                            key={date}
                            onClick={() => onSelectDate(date)}
                            type="button"
                          >
                            {count ?? "—"}
                          </button>
                        );
                      })}
                    </div>,
                  )}
                </div>
              ),
            )}
          </>
        ) : (
          filteredGroups.map(renderEquipmentRows)
        )}
      </div>
    </TimelinePopoverProvider>
  );

  function renderEquipmentRows(equipment: TimelineEquipment) {
    const isExpanded = mode === "equipment" && expanded.has(equipment.id);
    return (
      <Fragment key={equipment.id}>
        <div
          className="grid h-12 border-b border-slate-200/70"
          style={rowStyle}
        >
          <div className="sticky left-0 z-20 border-r border-slate-200 bg-slate-50">
            <button
              aria-expanded={isExpanded}
              aria-label={t(isExpanded ? "collapse" : "expand", {
                name: equipment.name,
              })}
              className="flex h-full w-full min-w-0 cursor-pointer items-center gap-2 px-3 text-left hover:bg-slate-100"
              onClick={() => onToggleGroup(equipment.id)}
              type="button"
            >
              <ChevronDown
                className={cn(
                  "size-3.5 shrink-0 text-slate-400 transition-transform",
                  !isExpanded && "-rotate-90",
                )}
              />
              <EquipmentThumbnail
                src={equipment.thumbnailUrl}
                name={equipment.name}
              />
              <span className="min-w-0 flex-1">
                <span
                  className="block truncate text-sm font-semibold"
                  title={equipment.name}
                >
                  {equipment.name}
                </span>
                <span className="block truncate text-sm text-slate-500">
                  {equipment.model}
                </span>
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-nums">
                {equipment.matchedCount}
              </span>
            </button>
          </div>
          {renderTrack(
            !isExpanded ? renderAvailabilityCells(equipment) : null,
            true,
          )}
        </div>
        {isExpanded
          ? equipment.assets.map((asset) => {
              const assetLabel = getTimelineAssetLabel(
                asset,
                t("serialUnavailable"),
              );
              const assetStatus = getAssetTimelineStatus(
                asset,
                anchor,
                eventsByAsset.get(asset.id) ?? [],
              );
              return (
                <div
                  className="grid h-10 border-b border-slate-100 last:border-b-0"
                  data-asset-id={asset.id}
                  key={asset.id}
                  style={rowStyle}
                >
                  <div className="sticky left-0 z-20 flex min-w-0 items-center gap-2.5 border-r border-slate-200 bg-white pl-10 pr-3.5 text-sm">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-1.5 shrink-0 rounded-full",
                        assetStatus === "rented"
                          ? "bg-primary"
                          : assetStatus === "available"
                            ? "bg-slate-300"
                            : "bg-slate-500",
                      )}
                    />
                    <span
                      className="min-w-0 flex-1 truncate font-medium"
                      title={assetLabel}
                    >
                      {assetLabel}
                    </span>
                    <button
                      type="button"
                      aria-label={t("blockAsset", { code: assetLabel })}
                      title={t("addBlock")}
                      onClick={() => onBlockAsset(asset.id)}
                      className="ml-auto grid size-7 shrink-0 cursor-pointer place-items-center rounded text-slate-400 hover:bg-slate-50 hover:text-primary"
                    >
                      <Plus className="size-3.5" />
                    </button>
                    <span
                      className="shrink-0 text-slate-400"
                      title={t(`status.${assetStatus}`)}
                    >
                      {assetStatus === "available" ? (
                        ""
                      ) : (
                        <TimelineStatusIcon
                          className="size-3.5"
                          status={assetStatus}
                        />
                      )}
                    </span>
                  </div>
                  {renderTrack(
                    (eventsByAsset.get(asset.id) ?? []).map((event) => {
                      const placement = eventPlacement(
                        event,
                        range.start,
                        range.end,
                        range.dates.length,
                      );
                      return placement ? (
                        <TimelineEventBar
                          event={event}
                          equipment={equipment}
                          asset={asset}
                          key={event.id}
                          {...placement}
                          onViewDetails={onViewEvent}
                        />
                      ) : null;
                    }),
                  )}
                </div>
              );
            })
          : null}
      </Fragment>
    );
  }
});
