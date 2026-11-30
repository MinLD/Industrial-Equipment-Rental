import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminReturnRequestsTable } from "@/components/admin/return-requests/admin-return-requests-table";
import { QueryProvider } from "@/providers/query-provider";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return {
    title: t("meta.returnRequests.title"),
    description: t("meta.returnRequests.description"),
  };
}

export default function AdminReturnRequestsPage() {
  return (
    <QueryProvider>
      <AdminReturnRequestsTable />
    </QueryProvider>
  );
}
