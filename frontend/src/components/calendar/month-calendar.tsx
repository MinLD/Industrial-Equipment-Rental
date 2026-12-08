"use client";

import { Calendar, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getIntlLocale } from "@/i18n/locales";
import { getMonthDays, shiftMonth } from "@/utils/calendar";
import { cn } from "@/utils/cn";

export function MonthCalendar({
  month,
  onMonthChange,
  today,
  isLoading,
  isRefreshing = false,
  onRefresh,
  renderDay,
  legend,
  errorState,
  productSelector,
}: {
  month: string;
  onMonthChange: (month: string) => void;
  today: string;
  isLoading?: boolean;
  isRefreshing?: boolean;
  onRefresh: () => void;
  renderDay: (date: string) => ReactNode;
  legend?: ReactNode;
  errorState?: ReactNode;
  productSelector?: ReactNode;
}) {
  const t = useTranslations("common.calendar");
  const tActions = useTranslations("common.actions");
  const locale = useLocale();
  const monthId = useId();
  const [year, monthNum] = month.split("-");
  const isCurrentMonth = today.slice(0, 7) === month;
  const monthDisplay =
    locale === "vi"
      ? t("monthYear", { month: Number(monthNum), year })
      : t("monthYear", {
          month: new Intl.DateTimeFormat(getIntlLocale(locale), {
            month: "long",
          }).format(new Date(Number(year), Number(monthNum) - 1, 1)),
          year,
        });
  const weekdays = [
    t("weekdays.mon"),
    t("weekdays.tue"),
    t("weekdays.wed"),
    t("weekdays.thu"),
    t("weekdays.fri"),
    t("weekdays.sat"),
    t("weekdays.sun"),
  ];

  return (
    <section aria-label={t("ariaLabel")} className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <Button
            aria-label={t("previousMonth")}
            className="size-9"
            onClick={() => onMonthChange(shiftMonth(month, -1))}
            size="icon"
            type="button"
            variant="secondary"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <div className="relative inline-flex items-center">
            <div className="flex h-9 items-center gap-2 rounded-md border border-input bg-background px-3 text-sm font-semibold text-foreground shadow-2xs transition-colors hover:border-primary">
              <Calendar className="size-4 text-primary" />
              <span>{monthDisplay}</span>
            </div>
            <input
              aria-label={t("selectMonth")}
              className="absolute inset-0 cursor-pointer opacity-0"
              id={monthId}
              onChange={(event) => {
                if (/^\d{4}-\d{2}$/.test(event.target.value))
                  onMonthChange(event.target.value);
              }}
              type="month"
              value={month}
            />
          </div>
          <Button
            aria-label={t("nextMonth")}
            className="size-9"
            onClick={() => onMonthChange(shiftMonth(month, 1))}
            size="icon"
            type="button"
            variant="secondary"
          >
            <ChevronRight className="size-4" />
          </Button>
          {productSelector}
          {!isCurrentMonth ? (
            <Button
            className="h-9 px-2.5 text-sm text-muted-foreground hover:text-foreground"
              onClick={() => onMonthChange(today.slice(0, 7))}
              size="sm"
              type="button"
              variant="ghost"
            >
              {t("backToCurrentMonth")}
            </Button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
          {legend}
          <Button
            className="h-9 shrink-0"
            disabled={isLoading || isRefreshing}
            onClick={onRefresh}
            size="sm"
            type="button"
            variant="secondary"
          >
            <RefreshCw className={cn("size-4", (isLoading || isRefreshing) && "animate-spin")} />
            <span className="hidden sm:inline">{tActions("reload")}</span>
          </Button>
        </div>
      </div>
      {errorState ?? (
        <div className="overflow-x-auto rounded border border-border">
          <div aria-busy={Boolean(isLoading || isRefreshing)} className="min-w-[840px]">
            <div className="grid grid-cols-7 border-b border-border bg-muted/40">
              {weekdays.map((day) => (
                <div
                  className="p-3 text-center text-sm font-medium text-muted-foreground"
                  key={day}
                >
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {getMonthDays(month).map((date, index) => (
                <div
                  data-date={date ?? undefined}
                  className={cn(
                    "min-h-28 border-b border-r border-border/70 p-2.5 [&:nth-child(7n)]:border-r-0",
                    !date && "bg-muted/15",
                    date === today && "bg-muted/20",
                  )}
                  key={date ?? `blank-${index}`}
                >
                  {date ? (
                    <>
                      <div className="mb-1.5 flex items-center justify-between">
                        <span
                          aria-current={date === today ? "date" : undefined}
                          className={cn(
                            "inline-flex size-7 items-center justify-center rounded-full text-sm font-medium tabular-nums",
                            date === today
                              ? "bg-hover-accent font-semibold text-hover-accent-foreground"
                              : "text-foreground/90",
                          )}
                        >
                          {Number(date.slice(-2))}
                        </span>
                        {date === today ? (
                          <span className="text-sm text-muted-foreground">
                            {t("today")}
                          </span>
                        ) : null}
                      </div>
                      {isLoading ? (
                        <Skeleton className="mt-1 h-10 w-full rounded" />
                      ) : (
                        renderDay(date)
                      )}
                    </>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
