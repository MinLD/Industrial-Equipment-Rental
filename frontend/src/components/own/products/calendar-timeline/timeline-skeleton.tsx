"use client";

import { useTranslations } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";
import {
  TIMELINE_PANELS_CLASS,
  TIMELINE_ROOT_CLASS,
  TIMELINE_SCROLL_CLASS,
} from "./timeline-layout";

export function TimelineGridSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="motion-reduce:[&_[data-slot=skeleton]]:animate-none"
      style={{ minWidth: "calc(var(--timeline-asset-width) + 560px)" }}
    >
      <div className="grid h-14 grid-cols-[var(--timeline-asset-width)_minmax(0,1fr)] border-b border-slate-200 bg-slate-50">
        <div className="flex items-center border-r border-slate-200 px-4">
          <Skeleton className="h-4 w-32" />
        </div>
        <div className="grid grid-cols-7 items-center justify-items-center gap-2 px-3">
          {Array.from({ length: 7 }, (_, index) => (
            <Skeleton className="h-7 w-8" key={index} />
          ))}
        </div>
      </div>
      {[0, 1].map((group) => (
        <div key={group}>
          <div className="grid h-12 grid-cols-[var(--timeline-asset-width)_minmax(0,1fr)] border-b border-slate-200/70 bg-slate-50">
            <div className="flex items-center gap-2 border-r border-slate-200 px-4">
              <Skeleton className="size-8 shrink-0" />
              <div className="min-w-0 space-y-2">
                <Skeleton className="h-3 w-24 md:w-36" />
                <Skeleton className="h-3 w-16" />
              </div>
            </div>
          </div>
          {[0, 1, 2].map((row) => (
            <div
              className="grid h-10 grid-cols-[var(--timeline-asset-width)_minmax(0,1fr)] border-b border-slate-100"
              key={row}
            >
              <div className="flex items-center border-r border-slate-200 pl-10">
                <Skeleton className="h-3 w-20" />
              </div>
              <div className="grid grid-cols-7 border-r border-slate-100 [&>span]:border-r [&>span]:border-slate-100">
                {Array.from({ length: 7 }, (_, index) => (
                  <span key={index} />
                ))}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function EquipmentTimelineSkeleton() {
  const t = useTranslations("own.products.timeline");
  return (
    <div
      className={TIMELINE_ROOT_CLASS}
      data-testid="equipment-timeline-skeleton"
      role="status"
      aria-label={t("loadingCalendar")}
      aria-busy="true"
    >
      <span className="sr-only">{t("loadingCalendar")}</span>
      <div
        aria-hidden="true"
        className="mb-5 flex shrink-0 flex-wrap items-start justify-between gap-3"
      >
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="mt-1.5 text-sm text-slate-500">{t("description")}</p>
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-8 w-36" />
        </div>
      </div>
      <div className={TIMELINE_PANELS_CLASS}>
        <div className="flex min-h-0 min-w-0 flex-col">
          <div
            aria-hidden="true"
            className="mb-4 grid shrink-0 grid-cols-2 gap-3 md:grid-cols-5"
          >
            {(
              [
                "total",
                "available",
                "occupied",
                "blocked",
                "unavailable",
              ] as const
            ).map((kind) => (
              <div
                className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3.5 shadow-2xs"
                key={kind}
              >
                <Skeleton className="hidden size-6 shrink-0 sm:block" />
                <div className="min-w-0">
                  <div className="text-sm leading-5 text-slate-500">
                    {t(`stats.${kind}`)}
                  </div>
                  <Skeleton className="mt-1 h-7 w-12" />
                </div>
              </div>
            ))}
          </div>
          <div className="flex min-h-0 min-w-0 flex-col rounded-xl border border-slate-200 bg-white shadow-2xs lg:flex-1">
            <div
              aria-hidden="true"
              className="shrink-0 space-y-3 border-b border-slate-200 p-3.5"
            >
              <div className="flex flex-wrap justify-between gap-3">
                <Skeleton className="h-[42px] w-72 max-w-full" />
                <div className="flex flex-wrap gap-2">
                  <Skeleton className="h-10 w-44" />
                  <Skeleton className="h-10 w-44" />
                </div>
              </div>
              <div className="flex flex-wrap justify-between gap-3">
                <Skeleton className="h-9 w-60" />
                <div className="flex flex-wrap gap-2">
                  <Skeleton className="h-9 w-48" />
                  <Skeleton className="h-9 w-52" />
                </div>
              </div>
            </div>
            <div
              data-testid="timeline-skeleton-scroll"
              className={TIMELINE_SCROLL_CLASS}
            >
              <TimelineGridSkeleton />
            </div>
            <div
              aria-hidden="true"
              className="flex shrink-0 justify-between gap-3 border-t border-slate-200 px-3.5 py-2.5"
            >
              <Skeleton className="h-8 w-36" />
              <Skeleton className="h-8 w-36" />
            </div>
          </div>
        </div>
        <aside
          aria-hidden="true"
          className="hidden min-h-0 space-y-4 overflow-y-auto xl:block"
        >
          {["h-72", "h-72", "h-44"].map((height, index) => (
            <div
              className={`space-y-5 rounded-xl border border-slate-200 bg-white p-4 ${height}`}
              key={index}
            >
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-4 w-3/5" />
            </div>
          ))}
        </aside>
      </div>
    </div>
  );
}
