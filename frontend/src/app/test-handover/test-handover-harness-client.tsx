"use client";

import { useSyncExternalStore } from "react";
import { OrdersManagementTable } from "@/components/own/orders/orders-management-table";
import { QueryProvider } from "@/providers/query-provider";

const emptySubscribe = () => () => {};

export function TestHandoverHarnessClient() {
  const isHydrated = useSyncExternalStore(emptySubscribe, () => true, () => false);

  return (
    <QueryProvider>
      <div
        className="h-screen w-full p-4"
        data-hydrated={isHydrated ? "true" : "false"}
        data-testid="test-handover-harness"
      >
        <OrdersManagementTable userId="supplier-user-1" />
      </div>
    </QueryProvider>
  );
}
