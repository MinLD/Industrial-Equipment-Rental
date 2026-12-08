"use client";

import { memo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { getMonthDays, shiftMonth } from "@/utils/calendar";
import type { OwnerUpcomingItem } from "@/lib/validations/owner-calendar";
import { cn } from "@/utils/cn";
import { type TimelineStatus } from "./timeline-model";
import { formatTimelineDate } from "./timeline-dates";
import { TimelineStatusIcon } from "./timeline-event";

export const TimelineMiniCalendar = memo(function TimelineMiniCalendar({
  month,
  anchor,
  today,
  from,
  to,
  onMonthChange,
  onSelect,
}: {
  month: string;
  anchor: string;
  today: string;
  from: string;
  to: string;
  onMonthChange: (month: string) => void;
  onSelect: (date: string) => void;
}) {
  const locale = useLocale();
  const t = useTranslations("own.products.timeline");
  const days = getMonthDays(month);
  return (
    <section
      aria-label={t("selectDate")}
      className="rounded-xl border border-slate-200 bg-white p-3.5"
    >
      <div className="mb-4 flex items-center justify-between gap-1">
        <button
          aria-label={t("previous")}
          className="grid size-8 cursor-pointer place-items-center rounded-md text-slate-500 hover:bg-slate-50"
          onClick={() => onMonthChange(shiftMonth(month, -1))}
          type="button"
        >
          <ChevronLeft className="size-4" />
        </button>
        <h2 className="text-sm font-semibold capitalize">
          {formatTimelineDate(`${month}-01`, locale, {
            month: "long",
            year: "numeric",
          })}
        </h2>
        <button
          aria-label={t("next")}
          className="grid size-8 cursor-pointer place-items-center rounded-md text-slate-500 hover:bg-slate-50"
          onClick={() => onMonthChange(shiftMonth(month, 1))}
          type="button"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center text-sm">
        {(locale === "en"
          ? ["M", "T", "W", "T", "F", "S", "S"]
          : ["T2", "T3", "T4", "T5", "T6", "T7", "CN"]
        ).map((day, index) => (
          <span className="pb-1 text-slate-400" key={index}>
            {day}
          </span>
        ))}
        {days.map((date, index) =>
          date ? (
            <button
              aria-label={formatTimelineDate(date, locale, {
                dateStyle: "full",
              })}
              aria-pressed={date === anchor}
              aria-current={date === today ? "date" : undefined}
              className={cn(
                "mx-auto grid size-7 cursor-pointer place-items-center rounded-full tabular-nums transition-colors hover:bg-slate-100",
                date === today
                  ? "bg-hover-accent font-semibold text-hover-accent-foreground hover:bg-hover-accent"
                  : date === anchor
                    ? "bg-slate-900 font-semibold text-white hover:bg-slate-700"
                    : date >= from && date <= to
                      ? "font-semibold text-primary"
                      : "text-slate-600",
              )}
              key={date}
              onClick={() => onSelect(date)}
              type="button"
            >
              {Number(date.slice(-2))}
            </button>
          ) : (
            <span key={`empty-${index}`} />
          ),
        )}
      </div>
    </section>
  );
});

export const TimelineLegend = memo(function TimelineLegend() {
  const t = useTranslations("own.products.timeline");
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="mb-4 text-sm font-semibold">{t("legend")}</h2>
      <div className="space-y-3.5">
        {(
          ["available", "rented", "blocked", "unavailable"] as TimelineStatus[]
        ).map((status) => (
          <div className="flex items-start gap-2.5" key={status}>
            <TimelineStatusIcon
              status={status}
              className={cn(
                "mt-0.5",
                status === "rented" ? "text-primary" : "text-slate-400",
              )}
            />
            <div>
              <p className="text-sm font-medium">{t(`status.${status}`)}</p>
              <p className="mt-0.5 text-sm leading-5 text-slate-500">
                {t(`legendText.${status}`)}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
});

export const TimelineUpcoming = memo(function TimelineUpcoming({
  items,
  assetSerials,
  total,
  onSelect,
  onViewAll,
  pendingId,
}: {
  items: OwnerUpcomingItem[];
  assetSerials: ReadonlyMap<string, string | null>;
  total: number;
  onSelect: (event: OwnerUpcomingItem) => void;
  onViewAll?: () => void;
  pendingId?: string | null;
}) {
  const t = useTranslations("own.products.timeline");
  const locale = useLocale();
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{t("upcoming")}</h2>
        {onViewAll ? (
          <button
            className="shrink-0 cursor-pointer text-sm text-primary hover:underline"
            onClick={onViewAll}
            type="button"
          >
            {t("viewAll")}
            {total ? ` (${total})` : ""}
          </button>
        ) : null}
      </div>
      <div className="divide-y divide-slate-100">
        {items.map((event) => (
          <button
            className="flex w-full cursor-pointer items-start gap-2.5 py-3 text-left first:pt-1 last:pb-0 hover:text-primary disabled:opacity-60"
            key={`${event.type}:${event.assetId}:${event.id}`}
            data-upcoming-id={event.id}
            data-upcoming-asset-id={event.assetId}
            disabled={pendingId === `${event.assetId}:${event.id}`}
            onClick={() => onSelect(event)}
            type="button"
          >
            <TimelineStatusIcon
              status={event.type === "Allocated" ? "rented" : "blocked"}
              className={cn(
                "mt-0.5",
                event.type === "Allocated" ? "text-primary" : "text-slate-400",
              )}
            />
            <span className="min-w-0 text-sm leading-5">
              <span className="block font-medium">
                {event.type === "Allocated"
                  ? (event.order?.subOrderCode ?? t("status.rented"))
                  : t("status.blocked")}
              </span>
              <span
                className="mt-0.5 block truncate text-slate-500"
                title={
                  assetSerials.get(event.assetId) || t("serialUnavailable")
                }
              >
                {event.listingName} ·{" "}
                {assetSerials.get(event.assetId) || t("serialUnavailable")}
              </span>
              <span className="block text-slate-500">
                {formatTimelineDate(event.startDate, locale)} –{" "}
                {formatTimelineDate(event.endDate, locale)}
              </span>
            </span>
          </button>
        ))}
        {!items.length ? (
          <p className="py-3 text-sm text-slate-500">{t("noUpcoming")}</p>
        ) : null}
      </div>
    </section>
  );
});
