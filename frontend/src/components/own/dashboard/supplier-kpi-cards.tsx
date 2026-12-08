"use client";

import {
  Banknote,
  CheckCircle2,
  Clock,
  Coins,
  FileCheck2,
  PackageCheck,
  ShoppingBag,
  TrendingUp,
  Truck,
  XCircle,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";
import { getIntlLocale } from "@/i18n/locales";
import type {
  InventoryListingStatisticsResponse,
  SupplierAnalyticsOverviewResponse,
} from "@/types/analytics";
import { calculateTotalListings } from "@/utils/analytics";

function formatCurrency(amount: number | null | undefined, intlLocale: string): string {
  if (amount == null || !Number.isFinite(amount)) return "—";
  return new Intl.NumberFormat(intlLocale).format(amount) + " ₫";
}

function formatNumber(value: number | null | undefined, intlLocale: string): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat(intlLocale).format(value);
}

export function SupplierKpiCards({
  overview,
  listingStats,
  isListingLoading,
  isLoading,
}: {
  overview?: SupplierAnalyticsOverviewResponse | null;
  listingStats?: InventoryListingStatisticsResponse | null;
  isListingLoading?: boolean;
  isLoading?: boolean;
}) {
  const t = useTranslations("own");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const totalListings = listingStats ? calculateTotalListings(listingStats) : undefined;
  const paidItems = overview?.rental.paidItems;
  const rentedQuantity = overview?.rental.rentedQuantity;

  return (
    <div className="space-y-4">
      {/* 4 Thẻ KPI chính của Nhà cung cấp (theo Mục 3.3) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Thẻ 1: Lượt thuê đã thanh toán */}
        <div className="relative overflow-hidden rounded-xl border border-border bg-card p-5 shadow-xs transition-shadow hover:shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("dashboard.kpi.paidRentalsTitle")}
            </span>
            <div className="grid size-9 place-items-center rounded-lg bg-blue-500/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400">
              <ShoppingBag className="size-4.5" />
            </div>
          </div>
          <div className="mt-3">
            {isLoading ? (
              <Skeleton className="h-8 w-24" />
            ) : (
              <div className="flex items-baseline gap-2">
                <p className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  {formatNumber(paidItems, intlLocale)}
                  <span className="ml-1 text-sm font-normal text-muted-foreground">
                    {t("dashboard.kpi.paidRentalsUnit")}
                  </span>
                </p>
                {rentedQuantity !== undefined ? (
                  <span className="text-xs text-muted-foreground">
                    {t("dashboard.kpi.paidRentalsMachines", { count: formatNumber(rentedQuantity, intlLocale) })}
                  </span>
                ) : null}
              </div>
            )}
            <p className="mt-1 text-xs text-muted-foreground">
              {t("dashboard.kpi.paidRentalsSubtitle")}
            </p>
          </div>
        </div>

        {/* Thẻ 2: Tổng tiền thuê đã thanh toán */}
        <div className="relative overflow-hidden rounded-xl border border-border bg-card p-5 shadow-xs transition-shadow hover:shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("dashboard.kpi.grossRentalTitle")}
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
                {formatCurrency(overview?.financial.grossRentalValue, intlLocale)}
              </p>
            )}
            <p className="mt-1 text-xs text-muted-foreground">
              {t("dashboard.kpi.grossRentalSubtitle")}
            </p>
          </div>
        </div>

        {/* Thẻ 3: Tiền đã nhận (Payout) */}
        <div className="relative overflow-hidden rounded-xl border border-border bg-card p-5 shadow-xs transition-shadow hover:shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("dashboard.kpi.payoutTitle")}
            </span>
            <div className="grid size-9 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400">
              <Banknote className="size-4.5" />
            </div>
          </div>
          <div className="mt-3">
            {isLoading ? (
              <Skeleton className="h-8 w-36" />
            ) : (
              <p className="text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 sm:text-3xl">
                {formatCurrency(overview?.financial.payoutCompleted, intlLocale)}
              </p>
            )}
            <p className="mt-1 text-xs text-muted-foreground">
              {t("dashboard.kpi.payoutSubtitle")}
            </p>
          </div>
        </div>

        {/* Thẻ 4: Tổng listing hiện có (từ InventoryService) */}
        <div className="relative overflow-hidden rounded-xl border border-border bg-card p-5 shadow-xs transition-shadow hover:shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("dashboard.kpi.totalListingsTitle")}
            </span>
            <div className="grid size-9 place-items-center rounded-lg bg-violet-500/10 text-violet-600 dark:bg-violet-500/20 dark:text-violet-400">
              <PackageCheck className="size-4.5" />
            </div>
          </div>
          <div className="mt-3">
            {isListingLoading ? (
              <Skeleton className="h-8 w-24" />
            ) : (
              <p className="text-2xl font-bold tracking-tight text-violet-600 dark:text-violet-400 sm:text-3xl">
                {formatNumber(totalListings, intlLocale)}
                <span className="ml-1 text-sm font-normal text-muted-foreground">
                  {t("dashboard.kpi.totalListingsUnit")}
                </span>
              </p>
            )}
            <p className="mt-1 text-xs text-muted-foreground">
              {t("dashboard.kpi.totalListingsSubtitle")}
            </p>
          </div>
        </div>
      </div>

      {/* Dải thông số phụ trợ bổ sung cho NCC */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <div className="flex items-center gap-3 rounded-lg border border-border/70 bg-card/60 p-3">
          <Clock className="size-4 text-blue-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground truncate">
              {t("dashboard.kpi.activeOrders")}
            </p>
            <p className="text-sm font-semibold tabular-nums">
              {isLoading ? "..." : formatNumber(overview?.orders.activeOrders, intlLocale)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-lg border border-border/70 bg-card/60 p-3">
          <FileCheck2 className="size-4 text-emerald-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground truncate">
              {t("dashboard.kpi.completedRentals")}
            </p>
            <p className="text-sm font-semibold tabular-nums">
              {isLoading ? "..." : formatNumber(overview?.rental.completedRentals, intlLocale)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-lg border border-border/70 bg-card/60 p-3">
          <Truck className="size-4 text-teal-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground truncate">
              {t("dashboard.kpi.rentedMachines")}
            </p>
            <p className="text-sm font-semibold tabular-nums">
              {isLoading
                ? "..."
                : t("dashboard.kpi.rentedMachinesValue", { count: formatNumber(rentedQuantity, intlLocale) })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-lg border border-border/70 bg-card/60 p-3">
          <Coins className="size-4 text-amber-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground truncate">
              {t("dashboard.kpi.depositHeld")}
            </p>
            <p className="text-sm font-semibold tabular-nums truncate">
              {isLoading ? "..." : formatCurrency(overview?.financial.depositCollected, intlLocale)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-lg border border-border/70 bg-card/60 p-3">
          <CheckCircle2 className="size-4 text-purple-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground truncate">
              {t("dashboard.kpi.supplierPayable")}
            </p>
            <p className="text-sm font-semibold tabular-nums truncate">
              {isLoading ? "..." : formatCurrency(overview?.financial.supplierPayable, intlLocale)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-lg border border-border/70 bg-card/60 p-3">
          <XCircle className="size-4 text-rose-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground truncate">
              {t("dashboard.kpi.rejectedItems")}
            </p>
            <p className="text-sm font-semibold tabular-nums">
              {isLoading ? "..." : formatNumber(overview?.orders.rejectedItems, intlLocale)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
