import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminRefundsTable } from "@/components/admin/refunds/admin-refunds-table";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return {
    title: t("meta.refunds.title"),
    description: t("meta.refunds.description"),
  };
}

export default function AdminRefundsPage() {
  return <AdminRefundsTable />;
}
