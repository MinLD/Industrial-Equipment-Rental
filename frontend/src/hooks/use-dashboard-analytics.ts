"use client";

import { HttpTransportType, HubConnectionState } from "@microsoft/signalr";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import {
  getAdminAnalyticsOverview,
  getAdminAnalyticsRevenue,
  getSupplierAnalyticsOverview,
  getSupplierAnalyticsRevenue,
} from "@/services/analytics-service";
import { refreshSession } from "@/services/auth-service";
import { createSignalRConnection } from "@/services/signalr-client";
import type { AnalyticsDataChangedEvent, AnalyticsGranularity } from "@/types/analytics";
import { resolveAnalyticsDateRange } from "@/utils/analytics";

type DashboardScope = "admin" | "supplier";
type DateRange = { from: string; to: string };

const ANALYTICS_EVENT = "AnalyticsDataChanged";
const REFRESH_WINDOW_MS = 750;
export const DASHBOARD_POLL_INTERVAL_MS = 60_000;

function isValidRange({ from, to }: DateRange) {
  if (!Number.isFinite(Date.parse(from)) || !Number.isFinite(Date.parse(to))) return false;
  try {
    resolveAnalyticsDateRange(from, to);
    return true;
  } catch {
    return false;
  }
}

export function useDashboardAnalytics(scope: DashboardScope, initialRange: DateRange) {
  const [range, setRange] = useState(initialRange);
  const [granularity, setGranularity] = useState<AnalyticsGranularity>("day");
  const [isRealtimeConnected, setIsRealtimeConnected] = useState(false);
  const queryClient = useQueryClient();
  const rangeIsValid = isValidRange(range);
  const queryKey = ["dashboard-analytics", scope] as const;
  const getOverview = scope === "admin" ? getAdminAnalyticsOverview : getSupplierAnalyticsOverview;
  const getRevenue = scope === "admin" ? getAdminAnalyticsRevenue : getSupplierAnalyticsRevenue;

  const queryOptions = {
    enabled: rangeIsValid,
    gcTime: DASHBOARD_POLL_INTERVAL_MS,
    staleTime: 30_000,
    retry: false,
    refetchOnMount: "always" as const,
    refetchInterval: (query: { state: { status: string } }): number | false =>
      !isRealtimeConnected || query.state.status === "error"
        ? DASHBOARD_POLL_INTERVAL_MS
        : false,
  };

  const overviewQuery = useQuery({
    ...queryOptions,
    queryKey: [...queryKey, "overview", range],
    queryFn: ({ signal }) => getOverview(range, signal),
  });
  const revenueQuery = useQuery({
    ...queryOptions,
    queryKey: [...queryKey, "revenue", range, granularity],
    queryFn: ({ signal }) => getRevenue({ ...range, granularity }, signal),
  });

  useEffect(() => {
    const key = ["dashboard-analytics", scope];
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let refreshing = false;
    let pending = false;
    let needsReconciliation = false;
    let accessRejected = false;

    function scheduleRefresh() {
      if (disposed || !pending || refreshing || timer || document.visibilityState !== "visible") return;
      timer = setTimeout(() => void flush(), REFRESH_WINDOW_MS);
    }

    async function flush() {
      timer = undefined;
      if (disposed || document.visibilityState !== "visible") return;
      refreshing = true;
      try {
        // Join an in-flight initial load, poll or manual refresh before reconciling.
        await queryClient.refetchQueries(
          { queryKey: key, type: "active", fetchStatus: "fetching" },
          { cancelRefetch: false },
        );
        if (disposed || document.visibilityState !== "visible") return;
        // Changes received during the wait are covered by the round starting now.
        pending = false;
        await queryClient.invalidateQueries(
          { queryKey: key, type: "active" },
          { cancelRefetch: false },
        );
      } finally {
        refreshing = false;
        scheduleRefresh();
      }
    }

    function queueRefresh() {
      if (disposed) return;
      pending = true;
      scheduleRefresh();
    }

    function connected() {
      if (disposed) return;
      setIsRealtimeConnected(true);
      if (needsReconciliation) queueRefresh();
      needsReconciliation = false;
    }

    function disconnected() {
      if (disposed) return;
      needsReconciliation = true;
      setIsRealtimeConnected(false);
    }

    const hub = createSignalRConnection("/hubs/analytics", {
      hubTag: "AnalyticsHub",
      isDisposed: () => disposed,
      onForbidden: () => { accessRejected = true; },
      onUnauthorized: () => { accessRejected = true; },
      refreshSession,
      transport: HttpTransportType.WebSockets,
    });

    function handleChange(event: AnalyticsDataChangedEvent) {
      const changedScope = event?.data?.scope;
      if (changedScope === "Finance" || changedScope === "Rental") queueRefresh();
    }

    async function start() {
      if (disposed || accessRejected || hub.state !== HubConnectionState.Disconnected) return;
      try {
        await hub.start();
        connected();
      } catch {
        disconnected();
      }
    }

    hub.on(ANALYTICS_EVENT, handleChange);
    hub.onreconnecting(disconnected);
    hub.onreconnected(connected);
    hub.onclose(disconnected);
    document.addEventListener("visibilitychange", scheduleRefresh);
    window.addEventListener("online", start);
    queueMicrotask(() => void start());

    return () => {
      disposed = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", scheduleRefresh);
      window.removeEventListener("online", start);
      hub.off(ANALYTICS_EVENT, handleChange);
      void hub.stop().catch(() => {});
    };
  }, [queryClient, scope]);

  return {
    ...range,
    granularity,
    overviewQuery,
    rangeIsValid,
    revenueQuery,
    setGranularity,
    setRange,
  };
}
