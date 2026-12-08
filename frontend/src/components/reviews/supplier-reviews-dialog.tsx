"use client";

import { useEffect, useMemo, useState } from "react";
import { Building2, MessageSquare } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DEFAULT_REVIEW_PAGE_SIZE,
  createEmptyReviewSummary,
  getReviewSummary,
  getSupplierReviews,
} from "@/services/review-service";
import type { ReviewItem, ReviewSummaryResponse } from "@/types/review";
import { RatingStars } from "./rating-stars";
import { ReviewFilterBar, type ReviewSortOption } from "./review-filter-bar";
import { ReviewItemCard } from "./review-item-card";

type SupplierReviewsDialogProps = {
  supplierId: string;
  supplierName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function SupplierReviewsDialog({
  supplierId,
  supplierName,
  open,
  onOpenChange,
}: SupplierReviewsDialogProps) {
  const t = useTranslations("reviews");
  const [summary, setSummary] = useState<ReviewSummaryResponse>(() =>
    createEmptyReviewSummary("supplier", supplierId),
  );
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedStar, setSelectedStar] = useState<number | null>(null);
  const [selectedSort, setSelectedSort] = useState<ReviewSortOption>("newest");

  useEffect(() => {
    if (!open || !supplierId) return;

    let isCancelled = false;

    async function fetchSupplierReviews() {
      setIsLoading(true);
      try {
        const [summaryRes, reviewsRes] = await Promise.all([
          getReviewSummary("supplier", supplierId),
          getSupplierReviews(supplierId, page, DEFAULT_REVIEW_PAGE_SIZE),
        ]);

        if (isCancelled) return;
        if (summaryRes) {
          setSummary(summaryRes);
        }
        if (reviewsRes) {
          setReviews(reviewsRes.items ?? []);
          setTotalCount(reviewsRes.totalCount ?? summaryRes?.reviewCount ?? 0);
          setTotalPages(reviewsRes.totalPages > 0 ? reviewsRes.totalPages : 1);
        }
      } catch {
        // Fallback
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    void fetchSupplierReviews();

    return () => {
      isCancelled = true;
    };
  }, [open, supplierId, page]);

  const displayedReviews = useMemo(() => {
    let result = [...reviews];
    if (selectedStar !== null) {
      result = result.filter((r) => r.rating === selectedStar);
    }

    result.sort((a, b) => {
      if (selectedSort === "highest") return b.rating - a.rating;
      if (selectedSort === "lowest") return a.rating - b.rating;
      const timeA = new Date(a.createdAtUtc || a.createdAt || 0).getTime();
      const timeB = new Date(b.createdAtUtc || b.createdAt || 0).getTime();
      return selectedSort === "oldest" ? timeA - timeB : timeB - timeA;
    });

    return result;
  }, [reviews, selectedStar, selectedSort]);

  const avgRating =
    summary.averageRating !== null && summary.averageRating > 0
      ? Number(summary.averageRating).toFixed(1)
      : "0.0";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto p-6 sm:rounded-2xl">
        <DialogHeader className="space-y-1">
          <DialogTitle className="flex items-center gap-2 text-lg font-bold text-foreground">
            <span className="flex size-8 items-center justify-center rounded-full bg-hover-accent text-primary">
              <Building2 className="size-4" aria-hidden="true" />
            </span>
            <span>{t("supplierDialog.title", { name: supplierName })}</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {t("supplierDialog.description")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 pt-2">
          {/* Compact Supplier Rating Summary */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-muted/20 p-4">
            <div className="flex items-center gap-4">
              <div className="text-3xl font-extrabold text-foreground">
                {avgRating}
                <span className="text-sm font-normal text-muted-foreground">
                  /5
                </span>
              </div>
              <div>
                <RatingStars
                  rating={summary.averageRating ?? 0}
                  size="md"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("supplierDialog.customerReviewCount", { count: summary.reviewCount || totalCount })}
                </p>
              </div>
            </div>
          </div>

          {/* Filter & Sort Bar */}
          <ReviewFilterBar
            totalCount={summary.reviewCount || totalCount}
            distribution={summary.ratingDistribution}
            selectedStar={selectedStar}
            onSelectStar={setSelectedStar}
            selectedSort={selectedSort}
            onSelectSort={setSelectedSort}
          />

          {/* Reviews List */}
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-28 w-full rounded-2xl" />
              <Skeleton className="h-28 w-full rounded-2xl" />
            </div>
          ) : displayedReviews.length > 0 ? (
            <div className="space-y-3">
              {displayedReviews.map((review, index) => {
                const key =
                  review.id || review.reviewId || `supplier-rev-${index}`;
                return <ReviewItemCard key={key} review={review} />;
              })}

              {totalPages > 1 ? (
                <div className="flex justify-center pt-3">
                  <Pagination aria-label={t("supplierDialog.paginationAria")}>
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious
                          aria-label={t("supplierDialog.prevAria")}
                          disabled={page <= 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          type="button"
                        >
                          <span>{t("supplierDialog.prev")}</span>
                        </PaginationPrevious>
                      </PaginationItem>
                      <PaginationItem>
                        <span className="whitespace-nowrap px-4 text-xs font-medium text-muted-foreground">
                          {t("supplierDialog.pageOf", { page, totalPages })}
                        </span>
                      </PaginationItem>
                      <PaginationItem>
                        <PaginationNext
                          aria-label={t("supplierDialog.nextAria")}
                          disabled={page >= totalPages}
                          onClick={() =>
                            setPage((p) => Math.min(totalPages, p + 1))
                          }
                          type="button"
                        >
                          <span>{t("supplierDialog.next")}</span>
                        </PaginationNext>
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border px-4 py-10 text-center">
              <div className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <MessageSquare className="size-5" aria-hidden="true" />
              </div>
              <h4 className="mt-3 text-sm font-semibold text-foreground">
                {selectedStar !== null
                  ? t("supplierDialog.emptyStarTitle", { stars: selectedStar })
                  : t("supplierDialog.emptyTitle")}
              </h4>
              {selectedStar !== null ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setSelectedStar(null)}
                  className="mt-3 text-xs"
                >
                  {t("supplierDialog.viewAllReviews")}
                </Button>
              ) : null}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
