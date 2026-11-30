import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminPayoutsTable } from "@/components/admin/payouts/admin-payouts-table";
import { getAdminPayoutsAction } from "@/services/actions/admin-payouts-actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return {
    title: t("meta.payouts.title"),
    description: t("meta.payouts.description"),
  };
}

export default function AdminPayoutsPage() {
  return <AdminPayoutsTable fetchPayouts={getAdminPayoutsAction} />;
}
