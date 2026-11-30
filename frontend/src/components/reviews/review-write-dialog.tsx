"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Loader2, LogIn } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/empty-state";
import { SearchableSelectField } from "@/components/forms/searchable-select-field";
import { getPendingReviews } from "@/services/review-service";
import type { PendingReviewItem } from "@/types/review";
import { ReviewCreateDialog } from "./review-create-dialog";

type ReviewWriteDialogProps = {
  listingId?: string;
  listingName: string;
  orderId?: string;
  itemId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isAuthenticated: boolean;
  onSuccess?: () => void;
};

// This adapter selects an eligible rental item. All entry points use the same
// creation form and upload queue in ReviewCreateDialog.
export function ReviewWriteDialog({
  listingId,
  listingName,
  orderId,
  itemId,
  open,
  onOpenChange,
  isAuthenticated,
  onSuccess,
}: ReviewWriteDialogProps) {
  const t = useTranslations("reviews");
  const hasDirectTarget = Boolean(orderId && itemId);
  const [pendingItems, setPendingItems] = useState<PendingReviewItem[]>([]);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!open || !isAuthenticated || hasDirectTarget) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setIsLoading(true);
      void getPendingReviews().then((response) => {
        if (!active) return;
        const items = (response.items ?? []).filter((item) =>
          (!listingId || item.listingId === listingId || item.equipmentListingId === listingId) &&
          (!orderId || item.orderId === orderId),
        );
        setPendingItems(items);
        setSelectedItemId(items[0]?.itemId ?? null);
      }).finally(() => {
        if (active) setIsLoading(false);
      });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, isAuthenticated, hasDirectTarget, listingId, orderId]);

  const target = hasDirectTarget && orderId && itemId
    ? { orderId, itemId, listingName }
    : pendingItems.find((item) => item.itemId === selectedItemId);

  if (isAuthenticated && target && (hasDirectTarget || !isLoading)) {
    return (
      <ReviewCreateDialog
        itemId={target.itemId}
        itemName={target.listingName || target.equipmentName || target.title || listingName}
        onOpenChange={onOpenChange}
        onSuccess={onSuccess}
        open={open}
        orderId={target.orderId}
        renderTargetSelector={!hasDirectTarget && pendingItems.length > 1 ? (disabled) => (
          <SearchableSelectField
            disabled={disabled}
            label={t("writeDialog.selectOrderLabel")}
            onChange={setSelectedItemId}
            options={pendingItems.map((item, index) => ({
              label: t("writeDialog.orderOptionLabel", { code: item.orderId.slice(0, 8), index: index + 1 }),
              value: item.itemId,
            }))}
            value={selectedItemId ?? ""}
          />
        ) : undefined}
      />
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("writeDialog.title")}</DialogTitle>
          <DialogDescription>{listingName}</DialogDescription>
        </DialogHeader>
        {!isAuthenticated ? (
          <EmptyState
            title={t("writeDialog.loginTitle")}
            description={t("writeDialog.loginDescription")}
            icon={<LogIn />}
            action={<Button asChild><Link href="/login">{t("writeDialog.loginButton")}</Link></Button>}
          />
        ) : isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground" role="status">
            <Loader2 className="size-5 animate-spin text-primary" />
            {t("writeDialog.checkingHistory")}
          </div>
        ) : (
          <EmptyState
            title={t("writeDialog.notEligibleTitle")}
            description={t("writeDialog.notEligibleDescription")}
          />
        )}
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)} type="button" variant="secondary">{t("writeDialog.close")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
