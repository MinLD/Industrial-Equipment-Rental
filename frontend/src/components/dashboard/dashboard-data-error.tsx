"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export function DashboardDataError({
  message,
  onRetry,
  isRetrying,
}: {
  message: string;
  onRetry: () => void;
  isRetrying: boolean;
}) {
  const t = useTranslations("common.actions");

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-error/20 bg-error/5 p-3 text-sm" role="alert">
      <p>{message}</p>
      <Button disabled={isRetrying} onClick={onRetry} size="sm" type="button" variant="secondary">
        {t(isRetrying ? "retrying" : "retry")}
      </Button>
    </div>
  );
}
