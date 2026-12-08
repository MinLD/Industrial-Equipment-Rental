"use client";

import { useLocale, useTranslations } from "next-intl";
import {
  BadgePercent,
  CheckCircle2,
  Clock,
  Coins,
  FileCheck2,
  Package,
  ShoppingBag,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import type { AdminAnalyticsOverviewResponse } from "@/types/analytics";
import { formatAdminNumber, formatAdminVnd } from "@/components/admin/admin-format";

export function AdminKpiCards({
  overview,
  isLoading,
}: {
  overview?: AdminAnalyticsOverviewResponse | null;
  isLoading?: boolean;
}) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const totalOrders = overview?.orders.totalOrders ?? 0;
  const paidOrders = overview?.orders.paidOrders ?? 0;
  const conversionRate = totalOrders > 0 ? Math.round((paidOrders / totalOrders) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative overflow-hidden rounded-xl border border-border bg-card p-5 shadow-xs transition-shadow hover:shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("dashboard.kpi.totalOrders")}
            </span>
            <div className="grid size-9 place-items-center rounded-lg bg-blue-500/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400">
              <ShoppingBag className="size-4.5" />
            </div>
          </div>
          <div className="mt-3">
            {isLoading ? (
              <Skeleton className="h-8 w-24" />
            ) : (
              <p className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {formatAdminNumber(totalOrders, locale)}
                <span className="ml-1 text-sm font-normal text-muted-foreground">
                  {t("dashboard.kpi.orderUnit")}
                </span>
              </p>
            )}
            <p className="mt-1 text-xs text-muted-foreground">
              {t("dashboard.kpi.totalOrdersDesc")}
            </p>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-border bg-card p-5 shadow-xs transition-shadow hover:shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("dashboard.kpi.paidOrders")}
            </span>
            <div className="grid size-9 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400">
              <CheckCircle2 className="size-4.5" />
            </div>
          </div>
          <div className="mt-3">
            {isLoading ? (
              <Skeleton className="h-8 w-24" />
            ) : (
              <div className="flex items-baseline gap-2">
                <p className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  {formatAdminNumber(paidOrders, locale)}
                  <span className="ml-1 text-sm font-normal text-muted-foreground">
                    {t("dashboard.kpi.orderUnit")}
                  </span>
                </p>
                <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                  {conversionRate}%
                </span>
              </div>
            )}
            <p className="mt-1 text-xs text-muted-foreground">
              {t("dashboard.kpi.paidOrdersDesc")}
            </p>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-border bg-card p-5 shadow-xs transition-shadow hover:shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("dashboard.kpi.gmv")}
            </span>
            <div className="grid size-9 place-items-center rounded-lg bg-hover-accent text-primary">
              <TrendingUp className="size-4.5" />
            </div>
          </div>
          <div className="mt-3">
            {isLoading ? (
              <Skeleton className="h-8 w-36" />
            ) : (
              <p className="text-2xl font-bold tracking-tight text-primary sm:text-3xl">
                {formatAdminVnd(overview?.financial.grossRentalValue, locale)}
              </p>
            )}
            <p className="mt-1 text-xs text-muted-foreground">
              {t("dashboard.kpi.gmvDesc")}
            </p>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-border bg-card p-5 shadow-xs transition-shadow hover:shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("dashboard.kpi.platformFee")}
            </span>
            <div className="grid size-9 place-items-center rounded-lg bg-violet-500/10 text-violet-600 dark:bg-violet-500/20 dark:text-violet-400">
              <BadgePercent className="size-4.5" />
            </div>
          </div>
          <div className="mt-3">
            {isLoading ? (
              <Skeleton className="h-8 w-32" />
            ) : (
              <p className="text-2xl font-bold tracking-tight text-violet-600 dark:text-violet-400 sm:text-3xl">
                {formatAdminVnd(overview?.financial.platformRevenue, locale)}
              </p>
            )}
            <p className="mt-1 text-xs text-muted-foreground">
              {t("dashboard.kpi.platformFeeDesc")}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <div className="flex items-center gap-3 rounded-lg border border-border/70 bg-card/60 p-3">
          <Clock className="size-4 text-blue-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground truncate">
              {t("dashboard.kpi.activeOrders")}
            </p>
            <p className="text-sm font-semibold tabular-nums">
              {isLoading ? "..." : formatAdminNumber(overview?.orders.activeOrders, locale)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-lg border border-border/70 bg-card/60 p-3">
          <FileCheck2 className="size-4 text-emerald-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground truncate">
              {t("dashboard.kpi.completedOrders")}
            </p>
            <p className="text-sm font-semibold tabular-nums">
              {isLoading ? "..." : formatAdminNumber(overview?.orders.completedOrders, locale)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-lg border border-border/70 bg-card/60 p-3">
          <XCircle className="size-4 text-rose-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground truncate">
              {t("dashboard.kpi.cancelledExpired")}
            </p>
            <p className="text-sm font-semibold tabular-nums">
              {isLoading
                ? "..."
                : formatAdminNumber(
                    (overview?.orders.cancelledOrders ?? 0) + (overview?.orders.expiredOrders ?? 0),
                    locale,
                  )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-lg border border-border/70 bg-card/60 p-3">
          <Package className="size-4 text-amber-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground truncate">
              {t("dashboard.kpi.rentalItems")}
            </p>
            <p className="text-sm font-semibold tabular-nums">
              {isLoading
                ? "..."
                : t("dashboard.kpi.rentalItemsCount", {
                    count: formatAdminNumber(overview?.rental.paidItems, locale),
                  })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-lg border border-border/70 bg-card/60 p-3">
          <Coins className="size-4 text-teal-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground truncate">
              {t("dashboard.kpi.depositCollected")}
            </p>
            <p className="text-sm font-semibold tabular-nums truncate">
              {isLoading ? "..." : formatAdminVnd(overview?.financial.depositCollected, locale)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-lg border border-border/70 bg-card/60 p-3">
          <TrendingUp className="size-4 text-purple-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground truncate">
              {t("dashboard.kpi.supplierPayout")}
            </p>
            <p className="text-sm font-semibold tabular-nums truncate">
              {isLoading ? "..." : formatAdminVnd(overview?.financial.payoutCompleted, locale)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
