import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { QueryProvider } from "@/providers/query-provider";
import { AdminDashboardView } from "@/components/admin/dashboard/admin-dashboard-view";
import {
  getAdminAnalyticsOverviewServer,
  getAdminAnalyticsRevenueServer,
} from "@/services/analytics-server-service";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return {
    title: t("meta.dashboard.title"),
    description: t("meta.dashboard.description"),
  };
}

export default async function AdminPage() {
  const [initialOverview, initialRevenue] = await Promise.all([
    getAdminAnalyticsOverviewServer(),
    getAdminAnalyticsRevenueServer({ granularity: "day" }),
  ]);

  return (
    <QueryProvider>
      <AdminDashboardView
        initialOverview={initialOverview}
        initialRevenue={initialRevenue}
      />
    </QueryProvider>
  );
}
