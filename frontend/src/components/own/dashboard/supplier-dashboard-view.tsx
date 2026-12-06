"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { AdminDateFilter } from "@/components/admin/dashboard/admin-date-filter";
import { DashboardDataError } from "@/components/dashboard/dashboard-data-error";
import { DASHBOARD_CACHE_TIME_MS, useDashboardAnalytics } from "@/hooks/use-dashboard-analytics";
import { getSupplierListingStatistics } from "@/services/analytics-service";
import { SupplierKpiCards } from "./supplier-kpi-cards";
import { SupplierRevenueChart } from "./supplier-revenue-chart";

export function SupplierDashboardView({
  initialRange,
}: {
  initialRange: { from: string; to: string };
}) {
  const t = useTranslations("own");
  const tData = useTranslations("common.dashboardData");
  const {
    from, to, granularity, overviewQuery, rangeIsValid, revenueQuery, setGranularity, setRange,
  } = useDashboardAnalytics("supplier", initialRange);

  // Inventory changes are independent of the Rental/Finance hub events.
  const listingStatsQuery = useQuery({
    queryKey: ["supplier-inventory-statistics"],
    queryFn: ({ signal }) => getSupplierListingStatistics(signal),
    gcTime: DASHBOARD_CACHE_TIME_MS,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: DASHBOARD_CACHE_TIME_MS,
  });

  const refreshOverview = () => void overviewQuery.refetch({ cancelRefetch: false });
  const refreshRevenue = () => void revenueQuery.refetch({ cancelRefetch: false });
  const refreshListings = () => void listingStatsQuery.refetch({ cancelRefetch: false });

  return (
    <div className="h-full overflow-y-auto space-y-6 p-4 sm:p-6 lg:p-8 pb-12">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-primary">
              {t("dashboard.portalBadge")}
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
          refreshListings();
        }}
        isLoading={overviewQuery.isFetching || revenueQuery.isFetching || listingStatsQuery.isFetching}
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
          {listingStatsQuery.isError ? (
            <DashboardDataError
              isRetrying={listingStatsQuery.isFetching}
              message={tData("listingsError")}
              onRetry={refreshListings}
            />
          ) : null}
          <SupplierKpiCards
            overview={overviewQuery.data}
            listingStats={listingStatsQuery.data}
            isLoading={overviewQuery.isPending}
            isListingLoading={listingStatsQuery.isPending}
          />

          <SupplierRevenueChart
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
