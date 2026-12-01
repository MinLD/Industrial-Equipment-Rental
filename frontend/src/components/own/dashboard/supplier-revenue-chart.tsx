"use client";

import { useMemo, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Skeleton } from "@/components/ui/skeleton";
import { getIntlLocale } from "@/i18n/locales";
import type {
  AnalyticsGranularity,
  SupplierAnalyticsRevenueResponse,
} from "@/types/analytics";

function formatCurrencyFull(value: number | null | undefined, intlLocale: string): string {
  if (value == null || !Number.isFinite(value)) return "0 ₫";
  return new Intl.NumberFormat(intlLocale).format(value) + " ₫";
}

type CustomTooltipProps = {
  active?: boolean;
  payload?: Array<{
    name: string;
    value: number;
    color: string;
    dataKey: string;
  }>;
  label?: string;
  granularity: AnalyticsGranularity;
};

function CustomChartTooltip({
  active,
  payload,
  label,
  granularity,
}: CustomTooltipProps) {
  const t = useTranslations("own");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);

  if (!active || !payload || payload.length === 0) return null;

  const formatDate = (dateString: string) => {
    if (!dateString) return "";
    const parts = dateString.split("-");
    if (parts.length < 3) return dateString;
    const [year, month, day] = parts;
    if (granularity === "month") {
      return t("dashboard.chart.axisMonth", { month, year: year.slice(2) });
    }
    return `${day}/${month}`;
  };

  const dateTitle = label
    ? granularity === "month"
      ? t("dashboard.chart.tooltip.month", { month: label.slice(5, 7), year: label.slice(0, 4) })
      : granularity === "week"
        ? t("dashboard.chart.tooltip.week", { date: formatDate(label) })
        : t("dashboard.chart.tooltip.day", { date: formatDate(label) })
    : "";

  return (
    <div className="rounded-lg border border-border bg-card/95 p-3 shadow-md backdrop-blur-xs text-xs">
      <p className="font-semibold text-foreground mb-2">{dateTitle}</p>
      <div className="space-y-1.5">
        {payload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span
                className="size-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}:
            </span>
            <span className="font-semibold tabular-nums text-foreground">
              {formatCurrencyFull(entry.value, intlLocale)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SupplierRevenueChart({
  error,
  revenue,
  granularity,
  onGranularityChange,
  isLoading,
}: {
  error?: ReactNode;
  revenue?: SupplierAnalyticsRevenueResponse | null;
  granularity: AnalyticsGranularity;
  onGranularityChange: (granularity: AnalyticsGranularity) => void;
  isLoading?: boolean;
}) {
  const t = useTranslations("own");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);

  const formatCurrencyShort = (value: number): string => {
    if (value >= 1_000_000_000) {
      return t("dashboard.chart.shortUnits.billion", {
        value: (value / 1_000_000_000).toFixed(1).replace(/\.0$/, ""),
      });
    }
    if (value >= 1_000_000) {
      return t("dashboard.chart.shortUnits.million", {
        value: (value / 1_000_000).toFixed(1).replace(/\.0$/, ""),
      });
    }
    if (value >= 1_000) {
      return t("dashboard.chart.shortUnits.thousand", {
        value: (value / 1_000).toFixed(0),
      });
    }
    return String(value);
  };

  const formatDateLabel = (dateString: string): string => {
    if (!dateString) return "";
    const parts = dateString.split("-");
    if (parts.length < 3) return dateString;
    const [year, month, day] = parts;

    if (granularity === "month") {
      return t("dashboard.chart.axisMonth", { month, year: year.slice(2) });
    }
    return `${day}/${month}`;
  };

  const chartData = useMemo(() => {
    return (revenue?.buckets ?? []).map((b) => ({
      date: b.periodStart,
      grossRentalValue: b.grossRentalValue,
      supplierPayout: b.supplierPayout,
      platformRevenue: b.platformRevenue,
      refundAmount: b.refundAmount,
    }));
  }, [revenue?.buckets]);

  const hasData = chartData.length > 0;
  const summaryPlaceholder = isLoading ? "..." : !revenue && error ? "—" : null;

  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
      {/* Header biểu đồ & Chọn granularity */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            {t("dashboard.chart.title")}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("dashboard.chart.description")}
          </p>
        </div>

        {/* Nút chọn granularity: ngày / tuần / tháng */}
        <div className="inline-flex items-center rounded-lg border border-border bg-muted/50 p-1 text-xs">
          <button
            type="button"
            className={`rounded-md px-3 py-1 font-medium transition-colors ${
              granularity === "day"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
            onClick={() => onGranularityChange("day")}
          >
            {t("dashboard.chart.granularity.day")}
          </button>
          <button
            type="button"
            className={`rounded-md px-3 py-1 font-medium transition-colors ${
              granularity === "week"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
            onClick={() => onGranularityChange("week")}
          >
            {t("dashboard.chart.granularity.week")}
          </button>
          <button
            type="button"
            className={`rounded-md px-3 py-1 font-medium transition-colors ${
              granularity === "month"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
            onClick={() => onGranularityChange("month")}
          >
            {t("dashboard.chart.granularity.month")}
          </button>
        </div>
      </div>

      {/* Thống kê tóm tắt 4 chỉ số tổng của kỳ */}
      <div className="mt-4 grid grid-cols-2 gap-2 border-y border-border/70 py-3 sm:grid-cols-4">
        <div>
          <span className="text-xs font-medium text-muted-foreground">
            {t("dashboard.chart.summary.totalRental")}
          </span>
          <p className="text-sm font-bold text-primary tabular-nums">
            {summaryPlaceholder ?? formatCurrencyFull(revenue?.totalGrossRentalValue, intlLocale)}
          </p>
        </div>
        <div>
          <span className="text-xs font-medium text-muted-foreground">
            {t("dashboard.chart.summary.payoutReceived")}
          </span>
          <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {summaryPlaceholder ?? formatCurrencyFull(revenue?.totalSupplierPayout, intlLocale)}
          </p>
        </div>
        <div>
          <span className="text-xs font-medium text-muted-foreground">
            {t("dashboard.chart.summary.platformFee")}
          </span>
          <p className="text-sm font-semibold tabular-nums text-foreground/80">
            {summaryPlaceholder ?? formatCurrencyFull(revenue?.totalPlatformRevenue, intlLocale)}
          </p>
        </div>
        <div>
          <span className="text-xs font-medium text-muted-foreground">
            {t("dashboard.chart.summary.totalRefund")}
          </span>
          <p className="text-sm font-semibold tabular-nums text-foreground/80">
            {summaryPlaceholder ?? formatCurrencyFull(revenue?.totalRefundAmount, intlLocale)}
          </p>
        </div>
      </div>

      {/* Vùng vẽ biểu đồ */}
      {error ? <div className="mt-4">{error}</div> : null}
      <div className={!revenue && error ? undefined : "mt-6 h-[320px] w-full"}>
        {isLoading ? (
          <div className="h-full w-full flex flex-col justify-end gap-3 pb-6">
            <Skeleton className="h-[200px] w-full" />
            <div className="flex justify-between">
              <Skeleton className="h-4 w-12" />
              <Skeleton className="h-4 w-12" />
              <Skeleton className="h-4 w-12" />
              <Skeleton className="h-4 w-12" />
            </div>
          </div>
        ) : !revenue && error ? null : !hasData ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            {t("dashboard.chart.empty")}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="colorSupplierGross" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-primary, #0284c7)" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="var(--color-primary, #0284c7)" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="colorSupplierPayout" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" opacity={0.6} />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={false}
                tickFormatter={formatDateLabel}
                fontSize={11}
                tickMargin={8}
                stroke="var(--muted-foreground)"
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tickFormatter={formatCurrencyShort}
                fontSize={11}
                tickMargin={8}
                stroke="var(--muted-foreground)"
                width={48}
              />
              <Tooltip
                content={<CustomChartTooltip granularity={granularity} />}
              />
              <Legend
                verticalAlign="top"
                align="right"
                iconType="circle"
                wrapperStyle={{ paddingBottom: 16, fontSize: 12 }}
              />
              <Area
                type="monotone"
                dataKey="grossRentalValue"
                name={t("dashboard.chart.series.grossRental")}
                stroke="var(--color-primary, #0284c7)"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#colorSupplierGross)"
              />
              <Area
                type="monotone"
                dataKey="supplierPayout"
                name={t("dashboard.chart.series.payout")}
                stroke="#10b981"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#colorSupplierPayout)"
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
