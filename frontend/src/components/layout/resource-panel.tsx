"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { DataTableState } from "@/components/data-table";
import { Skeleton } from "@/components/ui/skeleton";

export function ResourcePanel({
  isLoading,
  error,
  onRetry,
  children,
}: {
  isLoading: boolean;
  error?: string | null;
  onRetry: () => void;
  children: ReactNode;
}) {
  const t = useTranslations("common.actions");

  if (isLoading)
    return (
      <div aria-busy="true" aria-label={t("loadingData")} className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  if (error)
    return (
      <div className="grid min-h-64 justify-items-center content-center">
        <DataTableState message={error} onRetry={onRetry} variant="error" />
      </div>
    );
  return children;
}
