"use client";

import { useTranslations } from "next-intl";

import { DashboardDataError } from "@/components/dashboard/dashboard-data-error";
import { useDashboardAnalytics } from "@/hooks/use-dashboard-analytics";
import { AdminDateFilter } from "./admin-date-filter";
import { AdminKpiCards } from "./admin-kpi-cards";
import { AdminRevenueChart } from "./admin-revenue-chart";

export function AdminDashboardView({
  initialRange,
}: {
  initialRange: { from: string; to: string };
}) {
  const t = useTranslations("admin");
  const tData = useTranslations("common.dashboardData");
  const {
    from, to, granularity, overviewQuery, rangeIsValid, revenueQuery, setGranularity, setRange,
  } = useDashboardAnalytics("admin", initialRange);

  const refreshOverview = () => void overviewQuery.refetch({ cancelRefetch: false });
  const refreshRevenue = () => void revenueQuery.refetch({ cancelRefetch: false });

  return (
    <div className="h-full overflow-y-auto space-y-6 p-4 sm:p-6 lg:p-8 pb-12">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-primary">
              {t("dashboard.badge")}
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {t("dashboard.title")}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
            {t("dashboard.description")}
          </p>
        </div>
      </div>

      <AdminDateFilter
        canRefresh={rangeIsValid}
        from={from}
        to={to}
        onDateChange={(from, to) => setRange({ from, to })}
        onRefresh={() => {
          refreshOverview();
          refreshRevenue();
        }}
        isLoading={overviewQuery.isFetching || revenueQuery.isFetching}
      />

      {!rangeIsValid ? (
        <p className="text-sm text-muted-foreground" role="status">{tData("invalidDateRange")}</p>
      ) : (
        <>
          {overviewQuery.isError ? (
            <DashboardDataError
              isRetrying={overviewQuery.isFetching}
              message={tData("overviewError")}
              onRetry={refreshOverview}
            />
          ) : null}
          {!overviewQuery.isError || overviewQuery.data ? (
            <AdminKpiCards overview={overviewQuery.data} isLoading={overviewQuery.isPending} />
          ) : null}

          <AdminRevenueChart
            error={revenueQuery.isError ? (
              <DashboardDataError
                isRetrying={revenueQuery.isFetching}
                message={tData("revenueError")}
                onRetry={refreshRevenue}
              />
            ) : undefined}
            revenue={revenueQuery.data}
            granularity={granularity}
            onGranularityChange={setGranularity}
            isLoading={revenueQuery.isPending}
          />
        </>
      )}
    </div>
  );
}
