"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Calendar, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  type AnalyticsDatePreset,
  getDateRangeForPreset,
  getTodayDateString,
  resolveActiveDatePreset,
} from "@/utils/analytics";

export type DatePreset = AnalyticsDatePreset;

export function AdminDateFilter({
  canRefresh = true,
  from,
  to,
  onDateChange,
  onRefresh,
  isLoading,
}: {
  canRefresh?: boolean;
  from: string;
  to: string;
  onDateChange: (from: string, to: string) => void;
  onRefresh: () => void;
  isLoading?: boolean;
}) {
  const t = useTranslations("common.dateFilter");
  const fromInputId = useId();
  const toInputId = useId();
  const today = getTodayDateString();
  const [selectedPreset, setSelectedPreset] = useState<AnalyticsDatePreset | null>(() =>
    resolveActiveDatePreset({ from, to, today }),
  );

  const handlePreset = (preset: Exclude<AnalyticsDatePreset, "custom">) => {
    setSelectedPreset(preset);
    const range = getDateRangeForPreset(preset, today);
    onDateChange(range.from, range.to);
  };

  const activePreset = resolveActiveDatePreset({
    from,
    to,
    today,
    selectedPreset,
  });

  const is7d = activePreset === "7d";
  const is30d = activePreset === "30d";
  const isThisMonth = activePreset === "this-month";
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 shadow-xs md:flex-row md:items-center md:justify-between">
      {/* Quick presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
          <Calendar className="size-3.5" />
          {t("period")}
        </span>
        <button
          type="button"
          onClick={() => handlePreset("7d")}
          className={`min-h-11 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors md:min-h-8 ${
            is7d
              ? "outline outline-1 -outline-offset-1 outline-primary text-hover-accent-foreground shadow-xs"
              : "bg-muted/70 text-foreground hover:bg-muted"
          }`}
        >
          {t("last7Days")}
        </button>
        <button
          type="button"
          onClick={() => handlePreset("30d")}
          className={`min-h-11 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors md:min-h-8 ${
            is30d
              ? "outline outline-1 -outline-offset-1 outline-primary text-hover-accent-foreground shadow-xs"
              : "bg-muted/70 text-foreground hover:bg-muted"
          }`}
        >
          {t("last30Days")}
        </button>
        <button
          type="button"
          onClick={() => handlePreset("this-month")}
          className={`min-h-11 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors md:min-h-8 ${
            isThisMonth
              ? "outline outline-1 -outline-offset-1 outline-primary text-hover-accent-foreground shadow-xs"
              : "bg-muted/70 text-foreground hover:bg-muted"
          }`}
        >
          {t("thisMonth")}
        </button>
      </div>

      {/* Custom date range & refresh */}
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div className="grid w-full min-w-0 gap-2 text-xs text-muted-foreground sm:w-auto sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center">
          <div className="min-w-0">
            <label htmlFor={fromInputId} className="mb-1 block sm:sr-only">
              {t("fromDate")}
            </label>
            <input
              id={fromInputId}
              type="date"
              max={to || today}
              value={from}
              onChange={(e) => {
                setSelectedPreset("custom");
                onDateChange(e.target.value, to);
              }}
              className="h-11 w-full min-w-0 rounded-lg border border-border bg-background px-2 text-base md:h-8 md:text-xs text-foreground outline-hidden focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>
          <span className="hidden sm:block">{t("to")}</span>
          <div className="min-w-0">
            <label htmlFor={toInputId} className="mb-1 block sm:sr-only">
              {t("toDate")}
            </label>
            <input
              id={toInputId}
              type="date"
              min={from}
              max={today}
              value={to}
              onChange={(e) => {
                setSelectedPreset("custom");
                onDateChange(from, e.target.value);
              }}
              className="h-11 w-full min-w-0 rounded-lg border border-border bg-background px-2 text-base md:h-8 md:text-xs text-foreground outline-hidden focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-8 text-xs gap-1.5"
          onClick={onRefresh}
          disabled={!canRefresh || isLoading}
        >
          <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin" : ""}`} />
          {t("refresh")}
        </Button>
      </div>
    </div>
  );
}
