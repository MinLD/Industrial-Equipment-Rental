import { notFound } from "next/navigation";
import { AdminOrdersTable } from "@/components/admin/orders/admin-orders-table";
import { AdminRefundsTable } from "@/components/admin/refunds/admin-refunds-table";
import { AdminReturnRequestsTable } from "@/components/admin/return-requests/admin-return-requests-table";
import { AdminPayoutsTable } from "@/components/admin/payouts/admin-payouts-table";
import { OrdersManagementTable } from "@/components/own/orders/orders-management-table";
import { getAdminPayoutsAction } from "@/services/actions/admin-payouts-actions";

export const dynamic = "force-dynamic";

export default async function TestOrderListsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  if (process.env.E2E_TEST_HARNESS !== "true") notFound();
  const { view } = await searchParams;
  return (
    <main className="h-screen p-4">
      {view === "supplier" ? <OrdersManagementTable userId="0194eb8f-0000-7000-8000-000000000001" />
        : view === "admin" ? <AdminOrdersTable />
          : view === "returns" ? <AdminReturnRequestsTable />
          : view === "payouts" ? <AdminPayoutsTable fetchPayouts={getAdminPayoutsAction} />
            : <AdminRefundsTable />}
    </main>
  );
}
