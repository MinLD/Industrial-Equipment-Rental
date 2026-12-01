import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminDashboardView } from "@/components/admin/dashboard/admin-dashboard-view";
import { getDefaultAnalyticsDateRange } from "@/utils/analytics";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return {
    title: t("meta.dashboard.title"),
    description: t("meta.dashboard.description"),
  };
}

export default function AdminPage() {
  return <AdminDashboardView initialRange={getDefaultAnalyticsDateRange()} />;
}
