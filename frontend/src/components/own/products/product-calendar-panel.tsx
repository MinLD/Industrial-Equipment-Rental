"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { MonthCalendar } from "@/components/calendar/month-calendar";
import { DataTableState } from "@/components/data-table";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiResource } from "@/hooks/use-api-resource";
import type { ApiResult } from "@/services/api-error";
import type { EquipmentListingCalendar } from "@/types/inventory";
import { getMonthRange, getTodayDate } from "@/utils/calendar";
import type { ProductPageActions } from "./product-management-types";

export function ProductCalendarPanel({
  productId,
  fetchCalendar,
  revision = 0,
  productSelector,
  initialResult,
  initialToday,
  showTodaySummary = false,
}: {
  productId: string;
  fetchCalendar: ProductPageActions["fetchCalendar"];
  revision?: number;
  productSelector?: ReactNode;
  initialResult?: ApiResult<EquipmentListingCalendar> | null;
  initialToday?: string;
  showTodaySummary?: boolean;
}) {
  const t = useTranslations("own");
  const [today] = useState(() => initialToday ?? getTodayDate());
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [todaySnapshot, setTodaySnapshot] = useState<EquipmentListingCalendar | null>(() =>
    initialResult?.success ? initialResult.data : null,
  );
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [isSummaryRefreshing, setIsSummaryRefreshing] = useState(false);
  const request = useCallback(() => {
    void revision;
    return fetchCalendar(productId, getMonthRange(month));
  }, [fetchCalendar, productId, month, revision]);
  const calendar = useApiResource(request, true, initialResult);

  // Retain today's summary when browsing other months; it shares the month response.
  if (calendar.data && calendar.data !== todaySnapshot && calendar.data.days.some((day) => day.date === today)) {
    setTodaySnapshot(calendar.data);
  }
  const todayStats = todaySnapshot?.days.find((day) => day.date === today);
  const range = getMonthRange(month);
  const visibleData = calendar.data?.listingId === productId && calendar.data.from === range.from && calendar.data.to === range.to
    ? calendar.data
    : null;
  const days = useMemo(() => new Map(visibleData?.days.map((day) => [day.date, day])), [visibleData]);
  const isLoading = !visibleData && (calendar.isLoading || !calendar.error);
  const summary = [
    { label: t("products.calendarView.kpi.availableToday"), value: todayStats?.availableQuantity },
    { label: t("products.calendarView.kpi.rentedOrHeld"), value: todayStats?.occupiedQuantity },
    { label: t("products.calendarView.kpi.blocked"), value: todayStats?.blockedQuantity },
    { label: t("products.calendarView.kpi.totalPhysical"), value: todaySnapshot?.totalQuantity },
  ];
  const refreshCalendar = async () => {
    setSummaryError(null);
    const refreshMonth = calendar.refresh();
    if (showTodaySummary && month !== today.slice(0, 7)) {
      setIsSummaryRefreshing(true);
      try {
        const result = await fetchCalendar(productId, getMonthRange(today.slice(0, 7)));
        if (result.success) setTodaySnapshot(result.data);
        else setSummaryError(result.error.message);
      } catch (error) {
        setSummaryError(error instanceof Error ? error.message : t("products.calendarPanel.noData"));
      } finally {
        setIsSummaryRefreshing(false);
      }
    }
    await refreshMonth;
  };

  return (
    <div className="space-y-5">
      {showTodaySummary && (
        <dl aria-label={t("products.calendarView.todaySummary")} className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-4">
          {summary.map((item) => (
            <div className="min-w-0 bg-background p-4" key={item.label}>
              <dt className="text-sm leading-6 text-muted-foreground">{item.label}</dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                {!todaySnapshot && calendar.isLoading ? <Skeleton className="h-7 w-10" /> : item.value ?? "—"}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {summaryError && <p className="text-sm text-error" role="alert">{t("products.calendarView.todayStatsError", { error: summaryError })}</p>}
      {calendar.error && visibleData && <p className="text-sm text-error" role="alert">{calendar.error}</p>}
      <MonthCalendar
        productSelector={productSelector}
        errorState={calendar.error && !visibleData ? (
          <div className="grid min-h-64 place-items-center">
            <DataTableState message={calendar.error} onRetry={() => void calendar.refresh()} variant="error" />
          </div>
        ) : undefined}
        isLoading={isLoading}
        isRefreshing={(calendar.isLoading && Boolean(visibleData)) || isSummaryRefreshing}
        legend={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2"><span className="size-2 rounded-full border border-muted-foreground" />{t("products.calendarPanel.legend.available")}</span>
            <span className="inline-flex items-center gap-2"><span className="size-2 rounded-full bg-muted-foreground" />{t("products.calendarPanel.legend.inUse")}</span>
            <span className="inline-flex items-center gap-2"><span className="size-2 rounded-full bg-amber-500" />{t("products.calendarPanel.legend.blocked")}</span>
          </div>
        }
        month={month}
        onMonthChange={setMonth}
        onRefresh={() => void refreshCalendar()}
        renderDay={(date) => {
          const day = days.get(date);
          if (!day) return <p className="text-sm text-muted-foreground">{t("products.calendarPanel.noData")}</p>;
          return (
            <div className="space-y-1.5 text-sm leading-5">
              <p className="text-foreground">
                {day.availableQuantity > 0 ? t("products.calendarPanel.availableCount", { count: day.availableQuantity }) : t("products.calendarPanel.outOfStock")}
              </p>
              {day.occupiedQuantity > 0 && (
                <p className="flex items-center justify-between gap-2 text-muted-foreground">
                  <span className="inline-flex min-w-0 items-center gap-1.5"><span className="size-1.5 shrink-0 rounded-full bg-muted-foreground" />{t("products.calendarPanel.rented")}</span>
                  <span className="font-medium tabular-nums text-foreground">{day.occupiedQuantity}</span>
                </p>
              )}
              {day.blockedQuantity > 0 && (
                <p className="flex items-center justify-between gap-2 text-muted-foreground">
                  <span className="inline-flex min-w-0 items-center gap-1.5"><span className="size-1.5 shrink-0 rounded-full bg-amber-500" />{t("products.calendarPanel.blocked")}</span>
                  <span className="font-medium tabular-nums text-foreground">{day.blockedQuantity}</span>
                </p>
              )}
              {(day.suspendedOccupiedQuantity > 0 || day.suspendedBlockedQuantity > 0) && (
                <p className="text-muted-foreground">{t("products.calendarPanel.suspended", { count: day.suspendedOccupiedQuantity + day.suspendedBlockedQuantity })}</p>
              )}
            </div>
          );
        }}
        today={today}
      />
    </div>
  );
}
