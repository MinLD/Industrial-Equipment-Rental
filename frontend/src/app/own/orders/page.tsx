import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { OrdersManagementTable } from "@/components/own/orders/orders-management-table";
import { getCurrentUser } from "@/services/session-service";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("own");
  return { title: t("metadata.ordersTitle") };
}

export default async function OwnOrdersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?returnTo=%2Fown%2Forders");
  return <OrdersManagementTable userId={user.id} />;
}
