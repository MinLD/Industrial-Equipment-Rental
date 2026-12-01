import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SupplierDashboardView } from "@/components/own/dashboard/supplier-dashboard-view";
import { getDefaultAnalyticsDateRange } from "@/utils/analytics";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("own");
  return {
    title: t("metadata.dashboardTitle"),
    description: t("metadata.dashboardDescription"),
  };
}

export default function OwPage() {
  return <SupplierDashboardView initialRange={getDefaultAnalyticsDateRange()} />;
}
