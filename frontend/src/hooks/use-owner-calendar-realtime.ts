"use client";

import { HttpTransportType, HubConnectionState } from "@microsoft/signalr";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { z } from "zod";
import type { OwnerCalendarQuery } from "@/lib/validations/owner-calendar";
import { refreshSession } from "@/services/auth-service";
import { createSignalRConnection } from "@/services/signalr-client";
import { calendarChangeAffectsQuery } from "@/utils/owner-calendar";

const changeSchema = z.object({
  eventId: z.uuid(),
  listingId: z.uuid(),
  assetIds: z.array(z.uuid()),
  from: z.iso.date().nullable(),
  to: z.iso.date().nullable(),
});

export function useOwnerCalendarRealtime(
  params: OwnerCalendarQuery,
  today: string,
) {
  const queryClient = useQueryClient();
  const scope = useRef({ params, today });
  const refreshRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    scope.current = { params, today };
  }, [params, today]);
  const refresh = useCallback(() => refreshRef.current?.(), []);

  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending = false;
    let running = false;
    let rejected = false;
    let hasConnected = false;
    const seen = new Set<string>();
    async function flush() {
      timer = undefined;
      if (
        disposed ||
        !pending ||
        running ||
        document.visibilityState !== "visible"
      )
        return;
      pending = false;
      running = true;
      try {
        await queryClient.refetchQueries(
          {
            queryKey: ["owner-calendar"],
            type: "active",
            fetchStatus: "fetching",
          },
          { cancelRefetch: false },
        );
        if (!disposed)
          await Promise.all([
            queryClient.invalidateQueries(
              { queryKey: ["owner-calendar"], refetchType: "active" },
              { cancelRefetch: false },
            ),
            queryClient.invalidateQueries(
              { queryKey: ["owner-calendar-upcoming"], refetchType: "active" },
              { cancelRefetch: false },
            ),
            queryClient.invalidateQueries(
              { queryKey: ["owner-calendar-order"], refetchType: "active" },
              { cancelRefetch: false },
            ),
          ]);
      } finally {
        running = false;
        schedule();
      }
    }
    function schedule() {
      if (
        disposed ||
        !pending ||
        running ||
        timer ||
        document.visibilityState !== "visible"
      )
        return;
      timer = setTimeout(() => void flush(), 250);
    }
    function queue() {
      pending = true;
      schedule();
    }
    function firstDelivery(id: string) {
      if (seen.has(id)) return false;
      seen.add(id);
      if (seen.size > 1000) seen.delete(seen.values().next().value!);
      return true;
    }
    function calendarChanged(value: unknown) {
      const result = changeSchema.safeParse(value);
      if (!result.success || !firstDelivery(result.data.eventId)) return;
      if (
        calendarChangeAffectsQuery(
          result.data,
          scope.current.params,
          scope.current.today,
        )
      )
        queue();
    }
    function orderChanged(value: unknown) {
      const event = z.object({ eventId: z.uuid() }).safeParse(value);
      if (event.success && firstDelivery(event.data.eventId)) queue();
    }
    function connected() {
      if (!disposed) {
        if (hasConnected) queue();
        hasConnected = true;
      }
    }
    const hub = createSignalRConnection("/api/v1/rental/hubs/orders", {
      hubTag: "OwnerCalendarHub",
      transport: HttpTransportType.WebSockets,
      refreshSession,
      isDisposed: () => disposed,
      onForbidden: () => {
        rejected = true;
      },
      onUnauthorized: () => {
        rejected = true;
      },
    });
    async function start() {
      if (disposed || rejected || hub.state !== HubConnectionState.Disconnected)
        return;
      try {
        await hub.start();
        connected();
      } catch {
        // Connection diagnostics are logged by the shared SignalR client.
      }
    }
    refreshRef.current = queue;
    hub.on("InventoryCalendarChanged", calendarChanged);
    hub.on("SupplierSubOrderChanged", orderChanged);
    hub.onreconnected(connected);
    document.addEventListener("visibilitychange", schedule);
    window.addEventListener("online", start);
    queueMicrotask(() => void start());
    return () => {
      disposed = true;
      refreshRef.current = null;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
      window.removeEventListener("online", start);
      hub.off("InventoryCalendarChanged", calendarChanged);
      hub.off("SupplierSubOrderChanged", orderChanged);
      void hub.stop().catch(() => {});
    };
  }, [queryClient]);
  return { refresh };
}
