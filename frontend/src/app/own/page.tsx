import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { QueryProvider } from "@/providers/query-provider";
import { SupplierDashboardView } from "@/components/own/dashboard/supplier-dashboard-view";
import {
  getSupplierAnalyticsOverviewServer,
  getSupplierAnalyticsRevenueServer,
  getSupplierListingStatisticsServer,
} from "@/services/analytics-server-service";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("own");
  return {
    title: t("metadata.dashboardTitle"),
    description: t("metadata.dashboardDescription"),
  };
}

export default async function OwPage() {
  const [initialOverview, initialRevenue, initialListingStats] = await Promise.all([
    getSupplierAnalyticsOverviewServer(),
    getSupplierAnalyticsRevenueServer({ granularity: "day" }),
    getSupplierListingStatisticsServer(),
  ]);

  return (
    <QueryProvider>
      <SupplierDashboardView
        initialListingStats={initialListingStats}
        initialOverview={initialOverview}
        initialRevenue={initialRevenue}
      />
    </QueryProvider>
  );
}
