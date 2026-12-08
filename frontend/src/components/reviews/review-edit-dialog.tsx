"use client";

import { useEffect, useId, useState } from "react";
import { ImagePlus, Loader2, Pencil, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MediaAvatarUpload } from "@/components/media/media-avatar-upload";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/services/api-error";
import { getReviewMedia } from "@/services/review-attachment-service";
import {
  getReviewDetail,
  updateReviewWithMedia,
} from "@/services/review-service";
import type { ReviewItem } from "@/types/review";
import {
  getReviewComment,
  getReviewId,
  getReviewMediaList,
} from "@/utils/review";
import { RatingStars } from "./rating-stars";
import { ReviewMediaImage } from "./review-media-image";

type MediaDraftItem = {
  mediaId: string;
  previewUrl: string;
  isExisting: boolean;
  contentType?: string;
};

type ReviewEditDialogProps = {
  review: ReviewItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
};

export function ReviewEditDialog(props: ReviewEditDialogProps) {
  return (
    <ReviewEditDialogContent
      key={props.open && props.review ? getReviewId(props.review) : "closed"}
      {...props}
    />
  );
}

function ReviewEditDialogContent({
  review,
  open,
  onOpenChange,
  onSuccess,
}: ReviewEditDialogProps) {
  const t = useTranslations("reviews");
  const baseId = useId();
  const commentInputId = `${baseId}-edit-comment`;
  const commentHintId = `${baseId}-edit-comment-hint`;
  const ratingLabels: Record<number, string> = {
    1: t("editDialog.rating1"),
    2: t("editDialog.rating2"),
    3: t("editDialog.rating3"),
    4: t("editDialog.rating4"),
    5: t("editDialog.rating5"),
  };

  const reviewId = review ? getReviewId(review) : "";
  const [rating, setRating] = useState<number>(review?.rating ?? 5);
  const [comment, setComment] = useState<string>(
    review ? getReviewComment(review) : "",
  );
  const [etag, setEtag] = useState<string | null>(review?.etag ?? null);
  const [mediaList, setMediaList] = useState<MediaDraftItem[]>(() =>
    review
      ? getReviewMediaList(review).map((item) => ({ ...item, isExisting: true }))
      : [],
  );
  const [removedMediaIds, setRemovedMediaIds] = useState<string[]>([]);
  const [isLoadingDetail, setIsLoadingDetail] = useState(Boolean(open && reviewId));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [savedContent, setSavedContent] = useState({
    rating: review?.rating ?? 5,
    comment: review ? getReviewComment(review).trim() : "",
  });

  useEffect(() => {
    if (!open || !review) return;

    const id = getReviewId(review);
    if (!id) return;

    let isMounted = true;

    Promise.all([getReviewDetail(id), getReviewMedia(id)])
      .then(([{ review: detailReview, etag: detailEtag }, media]) => {
        if (!isMounted) return;
        setRating(detailReview.rating || review.rating || 5);
        setComment(getReviewComment(detailReview) || getReviewComment(review));
        setSavedContent({ rating: detailReview.rating, comment: getReviewComment(detailReview).trim() });
        if (detailEtag) {
          setEtag(detailEtag);
        }

        setMediaList(
          getReviewMediaList({ ...detailReview, media }).map((item) => ({
            ...item,
            isExisting: true,
          })),
        );
      })
      .catch((error: unknown) => {
        if (isMounted) setDetailError(error instanceof Error ? error.message : t("editDialog.loadMediaError"));
      })
      .finally(() => {
        if (isMounted) {
          setIsLoadingDetail(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [open, review, loadAttempt, t]);

  const handleRemovePhoto = (indexToRemove: number) => {
    setMediaList((prev) => {
      const target = prev[indexToRemove];
      if (target?.isExisting && target.mediaId) {
        setRemovedMediaIds((removed) =>
          removed.includes(target.mediaId)
            ? removed
            : [...removed, target.mediaId],
        );
      }
      return prev.filter((_, idx) => idx !== indexToRemove);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploadingMedia || detailError || isLoadingDetail) return;
    if (!reviewId) {
      toast.error(t("editDialog.missingReviewId"));
      return;
    }

    if (!rating || rating < 1 || rating > 5) {
      toast.error(t("editDialog.ratingRequired"));
      return;
    }

    const addedMedia = mediaList
      .filter((m) => !m.isExisting && m.mediaId)
      .map((m) => ({ mediaId: m.mediaId, mediaType: m.contentType }));

    try {
      setIsSubmitting(true);
      const result = await updateReviewWithMedia({
        reviewId,
        rating,
        comment: comment.trim() || null,
        etag,
        addedMedia,
        removedMediaIds,
        updateContent: rating !== savedContent.rating || comment.trim() !== savedContent.comment,
      });

      if (result.mediaError) {
        toast.warning(t("editDialog.mediaPartialWarning", { error: result.mediaError }));
      } else {
        toast.success(t("editDialog.updateSuccess"));
      }
      onOpenChange(false);
      onSuccess?.();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        toast.error(
          err.details?.detail ||
            err.details?.message ||
            t("editDialog.updateExpiredError"),
        );
        return;
      }
      toast.error(t("editDialog.updateGenericError"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="max-w-lg p-6 sm:rounded-2xl">
        <DialogHeader className="space-y-1">
          <DialogTitle className="flex items-center gap-2 text-lg font-bold">
            <span className="flex size-8 items-center justify-center rounded-full bg-hover-accent text-primary">
              <Pencil className="size-4" aria-hidden="true" />
            </span>
            <span>{t("editDialog.title")}</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {t("editDialog.description")}
          </DialogDescription>
        </DialogHeader>

        {detailError ? (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-lg bg-error/10 p-3 text-sm text-error">
            <span>{detailError}</span>
            <Button type="button" size="sm" variant="secondary" onClick={() => {
              setDetailError(null);
              setIsLoadingDetail(true);
              setLoadAttempt((value) => value + 1);
            }}>{t("editDialog.reload")}</Button>
          </div>
        ) : null}

        {isLoadingDetail ? (
          <div className="flex flex-col items-center justify-center py-10 space-y-3">
            <Loader2 className="size-7 animate-spin text-primary" aria-hidden="true" />
            <p className="text-xs text-muted-foreground">
              {t("editDialog.loadingDetail")}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5 pt-2">
            {/* Interactive Rating */}
            <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-muted/20 p-4 space-y-2">
              <span className="text-xs font-semibold text-foreground">
                {t("editDialog.overallQuality")}
              </span>
              <RatingStars
                rating={rating}
                interactive
                onRatingChange={setRating}
                size="xl"
              />
              <span className="text-xs font-medium text-primary transition-all">
                {ratingLabels[rating] || ""}
              </span>
            </div>

            {/* Comment */}
            <div className="space-y-1.5">
              <label
                htmlFor={commentInputId}
                className="block text-xs font-semibold text-foreground"
              >
                {t("editDialog.commentLabel")}
              </label>
              <p id={commentHintId} className="text-[11px] text-muted-foreground">
                {t("editDialog.commentHint")}
              </p>
              <Textarea
                id={commentInputId}
                aria-describedby={commentHintId}
                rows={4}
                disabled={isSubmitting}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={t("editDialog.commentPlaceholder")}
                className="resize-none text-xs"
              />
            </div>

            {/* Media Upload & Delete */}
            <div className="space-y-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <ImagePlus className="size-3.5 text-primary" aria-hidden="true" />
                <span>{t("editDialog.photosLabel", { count: mediaList.length })}</span>
              </span>
              <div className="flex flex-wrap items-center gap-3">
                {mediaList.length < 5 ? (
                  <MediaAvatarUpload
                    accept="image/*"
                    disabled={isSubmitting}
                    mode="multiple"
                    maxFiles={5 - mediaList.length}
                    onUploadingChange={setIsUploadingMedia}
                    onChange={(_, upload) => {
                      const uploads = Array.isArray(upload) ? upload : [upload];
                      setMediaList((prev) => {
                        const newMedia: MediaDraftItem[] = uploads.map((res) => ({
                          mediaId: res.mediaId,
                          contentType: res.contentType,
                          previewUrl: res.previewUrl || "",
                          isExisting: false,
                        }));
                        return [...prev, ...newMedia].slice(0, 5);
                      });
                    }}
                    size="md"
                    uploadLabel={t("editDialog.addPhoto")}
                    variant="add"
                  />
                ) : null}

                {mediaList.map((photo, pIdx) => (
                  <div
                    className="relative size-16 rounded-lg"
                    key={`${photo.mediaId}-${pIdx}`}
                  >
                    <div className="size-full overflow-hidden rounded-lg border border-border bg-background">
                      <ReviewMediaImage
                        reviewId={photo.isExisting ? reviewId : ""}
                        mediaId={photo.mediaId}
                        previewUrl={photo.previewUrl}
                        alt={t("editDialog.photoAlt", { index: pIdx + 1 })}
                        className="rounded-lg object-cover"
                        sizes="64px"
                      />
                    </div>
                    <button
                      aria-label={t("editDialog.removePhotoAria", { index: pIdx + 1 })}
                      className="absolute -right-1.5 -top-1.5 z-20 flex size-6 cursor-pointer items-center justify-center rounded-full bg-red-600 text-white shadow-md hover:bg-red-700"
                      onClick={() => handleRemovePhoto(pIdx)}
                      type="button"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                disabled={isSubmitting}
                onClick={() => onOpenChange(false)}
                className="rounded-lg text-xs"
              >
                {t("editDialog.cancel")}
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || isUploadingMedia || Boolean(detailError)}
                className="rounded-lg text-xs"
              >
                {isSubmitting ? (
                  <>
                    <Loader2
                      className="mr-1.5 size-3.5 animate-spin"
                      aria-hidden="true"
                    />
                    <span>{t("editDialog.saving")}</span>
                  </>
                ) : (
                  t("editDialog.saveChanges")
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
