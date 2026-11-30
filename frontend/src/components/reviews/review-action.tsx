"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { isValidUuid, resolveRentalItemReviewStatus } from "@/lib/validations/reviews";
import { Button } from "@/components/ui/button";
import { cn } from "@/utils/cn";
import { ReviewCreateDialog } from "./review-create-dialog";
import { ReviewViewDialog } from "./review-view-dialog";

type ReviewActionProps = {
  orderId?: string | null;
  itemId: string;
  itemName: string;
  itemStatus?: string | null;
  reviewStatus?: unknown;
  onRefresh?: () => void | Promise<void>;
  onActiveChange?: (active: boolean) => void;
  className?: string;
};

export function ReviewAction({
  orderId,
  itemId,
  itemName,
  itemStatus,
  reviewStatus,
  onRefresh,
  onActiveChange,
  className,
}: ReviewActionProps) {
  const t = useTranslations("reviews");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [isReloading, setIsReloading] = useState(false);
  const [createdReviewId, setCreatedReviewId] = useState<string | null>(null);

  useEffect(() => {
    onActiveChange?.(isCreateOpen || isViewOpen);
    return () => {
      onActiveChange?.(false);
    };
  }, [isCreateOpen, isViewOpen, onActiveChange]);

  const safeOnRefresh = useCallback(async () => {
    if (!onRefresh) return;
    try {
      await Promise.resolve(onRefresh());
    } catch (err) {
      // Background refresh rejection must not crash or trigger unhandled rejection
      console.warn("Background refresh in ReviewAction failed:", err);
    }
  }, [onRefresh]);

  const status = resolveRentalItemReviewStatus(reviewStatus, itemStatus);
  const validOrderId = orderId && isValidUuid(orderId) ? orderId : null;
  const activeReviewId = status.reviewId || createdReviewId;

  const handleReload = async () => {
    if (!onRefresh || isReloading) return;
    setIsReloading(true);
    try {
      await safeOnRefresh();
    } finally {
      setIsReloading(false);
    }
  };

  const renderActionContent = () => {
    if (status.state === "NOT_ELIGIBLE") {
      return null;
    }

    if (status.state === "EXPIRED") {
      return (
        <span className="rounded-md bg-muted/60 px-2.5 py-1 text-xs font-medium text-muted-foreground border border-border/50">
          {t("action.expired")}
        </span>
      );
    }

    if (status.state === "UNKNOWN") {
      return (
        <div className="inline-flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span className="flex items-center gap-1 text-amber-700">
            <AlertCircle className="size-3.5 shrink-0 text-amber-600" />
            {t("action.unknownStatus")}
          </span>
          {onRefresh && (
            <Button
              className="h-6 px-1.5 text-[11px]"
              disabled={isReloading}
              onClick={handleReload}
              size="sm"
              type="button"
              variant="ghost"
            >
              <RefreshCw
                className={cn("size-3", isReloading && "animate-spin")}
              />
              <span className="ml-1">{t("action.reload")}</span>
            </Button>
          )}
        </div>
      );
    }

    if (status.state === "REVIEWED" || Boolean(activeReviewId)) {
      return (
        <Button
          disabled={!activeReviewId}
          onClick={() => setIsViewOpen(true)}
          size="sm"
          type="button"
          variant="secondary"
        >
          {t("action.viewReview")}
        </Button>
      );
    }

    if (status.state === "AVAILABLE") {
      if (!validOrderId) {
        return (
          <div className="inline-flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Button
              disabled
              size="sm"
              title={t("action.invalidOrderIdTitle")}
              type="button"
            >
              {t("action.writeReview")}
            </Button>
            {onRefresh && (
              <Button
                className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                disabled={isReloading}
                onClick={handleReload}
                size="sm"
                type="button"
                variant="ghost"
              >
                <RefreshCw
                  className={cn("size-3", isReloading && "animate-spin")}
                />
                <span className="ml-1">{t("action.reloadOrder")}</span>
              </Button>
            )}
          </div>
        );
      }

      return (
        <Button
          onClick={() => setIsCreateOpen(true)}
          size="sm"
          type="button"
        >
          {t("action.writeReview")}
        </Button>
      );
    }

    return null;
  };

  const actionNode = renderActionContent();

  return (
    <div className={cn("inline-flex items-center gap-2", className)}>
      {actionNode}

      {validOrderId && (
        <ReviewCreateDialog
          itemId={itemId}
          itemName={itemName}
          onCreated={(newReviewId) => {
            setCreatedReviewId(newReviewId);
          }}
          onOpenChange={setIsCreateOpen}
          onRefresh={safeOnRefresh}
          open={isCreateOpen}
          orderId={validOrderId}
        />
      )}

      {activeReviewId && (
        <ReviewViewDialog
          onOpenChange={setIsViewOpen}
          onRefresh={safeOnRefresh}
          open={isViewOpen}
          reviewId={activeReviewId}
        />
      )}
    </div>
  );
}
