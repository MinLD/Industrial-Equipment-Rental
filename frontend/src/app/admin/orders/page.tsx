import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminOrdersTable } from "@/components/admin/orders/admin-orders-table";
import { QueryProvider } from "@/providers/query-provider";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return {
    title: t("meta.orders.title"),
    description: t("meta.orders.description"),
  };
}

export default function AdminOrdersPage() {
  return (
    <QueryProvider>
      <AdminOrdersTable />
    </QueryProvider>
  );
}
