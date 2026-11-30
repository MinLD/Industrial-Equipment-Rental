"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ExternalLink, Flag, Pencil, RotateCcw, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { ReviewItem } from "@/types/review";
import {
  getReviewAuthorAvatar,
  getReviewAuthorName,
  getReviewComment,
  getReviewDate,
  getReviewId,
  getReviewInitials,
} from "@/utils/review";
import { RatingStars } from "./rating-stars";
import { ReviewAttachments } from "./review-attachments";
import { ReviewReportDialog } from "./review-report-dialog";

type ReviewItemCardProps = {
  review: ReviewItem;
  editable?: boolean;
  onEdit?: (review: ReviewItem) => void;
  onWithdraw?: (review: ReviewItem) => void;
};

function getStatusBadge(
  status: string | null | undefined,
  labels: { withdrawn: string; hidden: string; visible: string },
) {
  const normalized = (status || "Visible").toLowerCase();
  if (normalized === "withdrawn") {
    return {
      label: labels.withdrawn,
      className: "border-border bg-muted text-muted-foreground",
    };
  }
  if (normalized === "hidden") {
    return {
      label: labels.hidden,
      className: "border-error/30 bg-error/10 text-error",
    };
  }
  return {
    label: labels.visible,
    className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700",
  };
}

export function ReviewItemCard({
  review,
  editable = false,
  onEdit,
  onWithdraw,
}: ReviewItemCardProps) {
  const t = useTranslations("reviews");
  const reviewId = getReviewId(review);
  const authorName = getReviewAuthorName(review);
  const avatarUrl = getReviewAuthorAvatar(review);
  const initials = getReviewInitials(authorName);
  const dateFormatted = getReviewDate(review);
  const comment = getReviewComment(review);
  const [helpfulCount, setHelpfulCount] = useState<number>(
    review.helpfulCount ?? 0,
  );
  const [hasLiked, setHasLiked] = useState(false);
  const [isReportDialogOpen, setIsReportDialogOpen] = useState(false);
  const [hasReported, setHasReported] = useState(false);

  const targetListingId = review.listingId || review.equipmentListingId;
  const targetListingName = review.listingName || review.equipmentName;
  const isWithdrawn = (review.status || "").toLowerCase() === "withdrawn";
  const statusBadge = getStatusBadge(review.status, {
    withdrawn: t("itemCard.statusWithdrawn"),
    hidden: t("itemCard.statusHidden"),
    visible: t("itemCard.statusVisible"),
  });

  const handleHelpfulClick = () => {
    if (hasLiked) {
      setHelpfulCount((prev) => Math.max(0, prev - 1));
      setHasLiked(false);
    } else {
      setHelpfulCount((prev) => prev + 1);
      setHasLiked(true);
      toast.success(t("itemCard.helpfulToast"));
    }
  };

  const handleOpenReportDialog = () => {
    if (!reviewId) {
      toast.error(t("itemCard.missingReviewId"));
      return;
    }
    setIsReportDialogOpen(true);
  };

  return (
    <div className="rounded-2xl border border-border bg-background p-5 shadow-xs transition-colors hover:border-border/80">
      <div className="flex flex-wrap items-start justify-between gap-4">
        {/* Author / Equipment info */}
        <div className="flex items-center gap-3">
          <Avatar className="size-11 border border-border">
            {avatarUrl ? (
              <AvatarImage src={avatarUrl} alt={authorName} />
            ) : null}
            <AvatarFallback className="bg-amber-100 text-sm font-semibold text-amber-800">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm font-semibold text-foreground">
                {editable && targetListingName ? targetListingName : authorName}
              </h4>
              {editable ? (
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusBadge.className}`}
                >
                  {statusBadge.label}
                </span>
              ) : null}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <RatingStars rating={review.rating} size="sm" />
              {dateFormatted ? (
                <>
                  <span aria-hidden="true">•</span>
                  <span>{dateFormatted}</span>
                </>
              ) : null}
              {targetListingId ? (
                <>
                  <span aria-hidden="true">•</span>
                  <Link
                    href={`/products/${encodeURIComponent(targetListingId)}`}
                    className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                  >
                    <span>
                      {!editable && targetListingName
                        ? targetListingName
                        : t("itemCard.viewEquipment")}
                    </span>
                    <ExternalLink className="size-3" aria-hidden="true" />
                  </Link>
                </>
              ) : null}
            </div>
          </div>
        </div>

        {/* Actions: Editable controls OR Report button */}
        {editable ? (
          !isWithdrawn ? (
            <div className="flex items-center gap-2">
              {onEdit ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => onEdit(review)}
                  className="h-8 gap-1.5 rounded-lg px-2.5 text-xs"
                  aria-label={t("itemCard.editAria", { target: targetListingName || reviewId })}
                >
                  <Pencil className="size-3.5" aria-hidden="true" />
                  <span>{t("itemCard.edit")}</span>
                </Button>
              ) : null}
              {onWithdraw ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => onWithdraw(review)}
                  className="h-8 gap-1.5 rounded-lg px-2.5 text-xs text-error hover:bg-error/10 hover:text-error"
                  aria-label={t("itemCard.withdrawAria", { target: targetListingName || reviewId })}
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  <span>{t("itemCard.withdraw")}</span>
                </Button>
              ) : null}
            </div>
          ) : null
        ) : (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={handleOpenReportDialog}
            disabled={hasReported}
            className={`h-8 gap-1.5 rounded-lg px-2.5 text-xs ${
              hasReported
                ? "cursor-default text-error/60"
                : "text-muted-foreground/60 hover:bg-muted hover:text-error"
            }`}
            aria-label={
              hasReported
                ? t("itemCard.reportedAria", { author: authorName })
                : t("itemCard.reportAria", { author: authorName })
            }
          >
            <Flag
              className={`size-3.5 ${hasReported ? "fill-error/30" : ""}`}
              aria-hidden="true"
            />
            <span>{hasReported ? t("itemCard.reported") : t("itemCard.report")}</span>
          </Button>
        )}
      </div>

      {/* Review content */}
      {comment ? (
        <p className="mt-3.5 whitespace-pre-line text-sm leading-relaxed text-foreground">
          {comment}
        </p>
      ) : null}

      {/* Media attachments */}
      <ReviewAttachments
        key={`${reviewId}:${review.version ?? review.updatedAtUtc ?? review.updatedAt ?? ""}`}
        reviewId={reviewId}
      />

      {/* Footer: Helpful button (only on public view) */}
      {!editable ? (
        <div className="mt-4 flex items-center justify-end border-t border-border/50 pt-3">
          <button
            type="button"
            onClick={handleHelpfulClick}
            className={`inline-flex cursor-pointer items-center gap-1.5 text-xs transition-colors ${
              hasLiked
                ? "font-semibold text-primary"
                : "text-muted-foreground hover:text-foreground"
            }`}
            aria-label={t("itemCard.helpfulAria")}
          >
            <ThumbsUp
              className={`size-3.5 ${hasLiked ? "fill-primary" : ""}`}
              aria-hidden="true"
            />
            <span>{t("itemCard.helpful")} {helpfulCount > 0 ? `(${helpfulCount})` : ""}</span>
          </button>
        </div>
      ) : null}

      {/* Report Review Dialog */}
      {!editable ? (
        <ReviewReportDialog
          reviewId={reviewId}
          authorName={authorName}
          open={isReportDialogOpen}
          onOpenChange={setIsReportDialogOpen}
          onSuccess={() => setHasReported(true)}
        />
      ) : null}
    </div>
  );
}
