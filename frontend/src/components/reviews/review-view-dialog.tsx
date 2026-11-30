"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Film,
  Flag,
  Loader2,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { getIntlLocale } from "@/i18n/locales";
import {
  getReviewDetail,
  getReviewMedia,
  getReviewViewerId,
} from "@/services/review-attachment-service";
import type { ReviewDetail, ReviewMediaItem } from "@/types/reviews";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ReviewMediaGallery } from "./review-media-gallery";
import { ReviewReportDialog } from "./review-report-dialog";
import { RatingStars } from "./rating-stars";
import {
  MAX_REVIEW_ATTACHMENTS,
  useReviewAttachments,
} from "./use-review-attachments";

type ReviewViewDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reviewId: string;
  onRefresh?: () => void | Promise<void>;
};

export function ReviewViewDialog({
  open,
  onOpenChange,
  reviewId,
  onRefresh,
}: ReviewViewDialogProps) {
  const t = useTranslations("reviews");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [review, setReview] = useState<ReviewDetail | null>(null);
  const [attachments, setAttachments] = useState<ReviewMediaItem[]>([]);
  const [currentEtag, setCurrentEtag] = useState<string>("");
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportedReviewId, setReportedReviewId] = useState<string | null>(null);

  const [deletingMediaId, setDeletingMediaId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [galleryRefreshError, setGalleryRefreshError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const fetchAbortCtrlRef = useRef<AbortController | null>(null);

  const {
    files,
    filesRef,
    isMutating,
    validationError,
    addFiles,
    removeFile,
    resumeQueue,
    detachSingle,
    reset: resetAttachments,
    clearValidationError,
  } = useReviewAttachments({
    sessionId: reviewId,
    onEtagUpdate: (newEtag) => setCurrentEtag(newEtag),
  });

  const loadData = () => {
    if (!reviewId) return;

    fetchAbortCtrlRef.current?.abort();
    const abortCtrl = new AbortController();
    fetchAbortCtrlRef.current = abortCtrl;

    setLoading(true);
    setError(null);
    setActionError(null);
    setGalleryRefreshError(null);

    Promise.allSettled([
      getReviewDetail(reviewId, { signal: abortCtrl.signal }),
      getReviewMedia(reviewId, { signal: abortCtrl.signal }),
      getReviewViewerId({ signal: abortCtrl.signal }),
    ])
      .then(([detailRes, mediaRes, viewerRes]) => {
        if (!abortCtrl.signal.aborted) {
          if (detailRes.status === "rejected") throw detailRes.reason;
          setReview(detailRes.value.review);
          setCurrentEtag(detailRes.value.etag);
          setAttachments(mediaRes.status === "fulfilled" ? mediaRes.value : []);
          setGalleryRefreshError(mediaRes.status === "rejected"
            ? t("viewDialog.mediaLoadError")
            : null);
          setViewerId(viewerRes.status === "fulfilled" ? viewerRes.value : null);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!abortCtrl.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : t("viewDialog.loadDetailError"),
          );
          setLoading(false);
        }
      });
  };

  useEffect(() => {
    if (!open || !reviewId) {
      fetchAbortCtrlRef.current?.abort();
      resetAttachments();
      return;
    }

    const timer = setTimeout(() => {
      loadData();
    }, 0);

    return () => {
      clearTimeout(timer);
      fetchAbortCtrlRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reviewId]);

  const handleAddNewFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files;
    if (!selected || selected.length === 0 || !reviewId || isMutating) return;

    setActionError(null);
    setGalleryRefreshError(null);
    clearValidationError();

    const added = await addFiles(selected, attachments);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!added.length) return;

    try {
      const res = await resumeQueue(reviewId, currentEtag);
      setCurrentEtag(res.finalEtag);

      // Tải lại danh sách attachment để đồng bộ
      try {
        const freshMedia = await getReviewMedia(reviewId);
        setAttachments(freshMedia);

        // Loại bản ghi local đã hoàn tất
        const attachedMediaIds = new Set(freshMedia.map((m) => m.mediaId));
        for (const f of filesRef.current) {
          if (f.status === "attached" || (f.mediaId && attachedMediaIds.has(f.mediaId))) {
            removeFile(f.localId);
          }
        }

        if (onRefresh) {
          Promise.resolve(onRefresh()).catch((err) => {
            console.warn("Background refresh failed after media attachment:", err);
          });
        }
      } catch {
        // Tải lại gallery lỗi: hiển thị lỗi refresh riêng, không biến attachment thành failed
        setGalleryRefreshError(t("viewDialog.galleryRefreshAfterUploadError"));
      }

      if (!res.success) {
        setActionError(t("viewDialog.attachIncompleteError"));
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : t("viewDialog.attachNewError"),
      );
    } finally {
      // Chỉ reset HTML input để có thể chọn lại file, không resetAttachments()
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleRetryAndContinue = async (localId?: string) => {
    if (!reviewId || !currentEtag || isMutating) return;
    setActionError(null);
    setGalleryRefreshError(null);
    clearValidationError();

    try {
      const res = await resumeQueue(reviewId, currentEtag, localId);
      setCurrentEtag(res.finalEtag);

      try {
        const freshMedia = await getReviewMedia(reviewId);
        setAttachments(freshMedia);

        const attachedMediaIds = new Set(freshMedia.map((m) => m.mediaId));
        for (const f of filesRef.current) {
          if (f.status === "attached" || (f.mediaId && attachedMediaIds.has(f.mediaId))) {
            removeFile(f.localId);
          }
        }

        if (onRefresh) {
          Promise.resolve(onRefresh()).catch((err) => {
            console.warn("Background refresh failed after retry:", err);
          });
        }
      } catch {
        setGalleryRefreshError(t("viewDialog.galleryRefreshAfterRetryError"));
      }

      if (!res.success) {
        setActionError(t("viewDialog.attachRetryIncompleteError"));
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("viewDialog.retryFailed"));
    }
  };

  const handleReloadGallery = async () => {
    if (!reviewId || isMutating) return;
    setGalleryRefreshError(null);
    try {
      const freshMedia = await getReviewMedia(reviewId);
      setAttachments(freshMedia);
      const attachedMediaIds = new Set(freshMedia.map((m) => m.mediaId));
      for (const f of filesRef.current) {
        if (f.status === "attached" || (f.mediaId && attachedMediaIds.has(f.mediaId))) {
          removeFile(f.localId);
        }
      }
    } catch (err) {
      setGalleryRefreshError(
        err instanceof Error ? err.message : t("viewDialog.reloadGalleryError"),
      );
    }
  };

  const handleDeleteItem = async (item: ReviewMediaItem) => {
    if (deletingMediaId || isMutating || !reviewId) return;
    setActionError(null);
    setDeletingMediaId(item.mediaId);

    try {
      const res = await detachSingle(reviewId, item.mediaId, currentEtag);
      setCurrentEtag(res.finalEtag);

      if (res.success) {
        setAttachments((prev) => prev.filter((m) => m.mediaId !== item.mediaId));
        if (onRefresh) {
          Promise.resolve(onRefresh()).catch((err) => {
            console.warn("Background refresh failed after media deletion:", err);
          });
        }
      } else {
        setActionError(res.error || t("viewDialog.deleteError"));
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : t("viewDialog.deleteError"),
      );
    } finally {
      setDeletingMediaId(null);
    }
  };

  const formatDate = (dateString?: string | null) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return dateString;
    return new Intl.DateTimeFormat(intlLocale, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Ho_Chi_Minh",
    }).format(date);
  };

  // Total count = server attachments + local unattached files
  const serverMediaIdSet = new Set(attachments.map((m) => m.mediaId));
  const unattachedLocalFiles = files.filter(
    (f) => !f.mediaId || !serverMediaIdSet.has(f.mediaId),
  );
  const totalItemCount = attachments.length + unattachedLocalFiles.length;
  const isAuthor = Boolean(viewerId && review?.authorId.toLowerCase() === viewerId);
  const canManageAttachments = isAuthor && review?.authorState.toLowerCase() === "active";
  const canReport = Boolean(viewerId && review && !isAuthor);

  return (
    <Dialog
      onOpenChange={(nextOpen) => {
        if (!nextOpen && isMutating) return;
        if (!nextOpen) {
          resetAttachments();
          setIsReportOpen(false);
        }
        onOpenChange(nextOpen);
      }}
      open={open}
    >
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-xl"
        onEscapeKeyDown={(e) => {
          if (isMutating) e.preventDefault();
        }}
        onPointerDownOutside={(e) => {
          if (isMutating) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t("viewDialog.title")}</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {t("viewDialog.description")}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-6 animate-spin text-primary" />
            <span>{t("viewDialog.loading")}</span>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-8 gap-3 text-center">
            <AlertCircle className="size-8 text-error" />
            <p className="text-xs text-foreground max-w-sm">{error}</p>
            <Button onClick={loadData} size="sm" variant="secondary">
              <RefreshCw className="mr-1.5 size-3.5" />
              {t("viewDialog.reload")}
            </Button>
          </div>
        ) : review ? (
          <div className="space-y-4 py-2">
            {validationError && (
              <div className="flex items-start gap-2 rounded-md bg-warning/10 p-2.5 text-xs text-foreground border border-warning/30">
                <AlertCircle className="size-4 shrink-0 text-warning mt-0.5" />
                <span>{validationError}</span>
              </div>
            )}

            {actionError && (
              <div className="flex items-center gap-2 rounded-md bg-error/10 p-3 text-xs text-foreground">
                <AlertCircle className="size-4 shrink-0 text-error" />
                <span>{actionError}</span>
              </div>
            )}

            {galleryRefreshError && (
              <div className="flex items-center justify-between rounded-md border border-warning/30 bg-warning/10 p-2.5 text-xs text-foreground">
                <span>{galleryRefreshError}</span>
                <Button
                  disabled={isMutating}
                  onClick={handleReloadGallery}
                  size="sm"
                  type="button"
                  variant="secondary"
                >
                  <RefreshCw className="mr-1 size-3" />
                  {t("viewDialog.retry")}
                </Button>
              </div>
            )}

            {/* Rating and date */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div className="flex items-center gap-3">
                <RatingStars size="lg" rating={review.rating} />
                <span className="text-xs font-semibold text-foreground">
                  {t("viewDialog.ratingOutOfFive", { rating: review.rating })}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <CalendarDays className="size-3.5" />
                <span>{formatDate(review.createdAt)}</span>
              </div>
            </div>

            {/* Comment */}
            <div className="space-y-1">
              <h4 className="text-xs font-semibold text-foreground">{t("viewDialog.commentHeading")}</h4>
              {review.comment ? (
                <p className="rounded-lg bg-muted/30 p-3 text-xs leading-relaxed text-foreground whitespace-pre-wrap">
                  {review.comment}
                </p>
              ) : (
                <p className="text-xs italic text-muted-foreground">
                  {t("viewDialog.noComment")}
                </p>
              )}
            </div>

            {/* Media attachments */}
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-foreground">
                  {t("viewDialog.mediaHeading", { count: totalItemCount, max: MAX_REVIEW_ATTACHMENTS })}
                </h4>
                {canManageAttachments && !galleryRefreshError && totalItemCount < MAX_REVIEW_ATTACHMENTS && (
                  <Button
                    className="h-7 text-xs"
                    disabled={isMutating}
                    onClick={() => fileInputRef.current?.click()}
                    size="sm"
                    variant="secondary"
                  >
                    {isMutating ? (
                      <>
                        <Loader2 className="mr-1.5 size-3 animate-spin" />
                        {t("viewDialog.processing")}
                      </>
                    ) : (
                      <>
                        <Plus className="mr-1 size-3" />
                        {t("viewDialog.addFile")}
                      </>
                    )}
                  </Button>
                )}
              </div>

              <input
                accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                className="hidden"
                data-testid="review-view-file-input"
                disabled={isMutating || !canManageAttachments || Boolean(galleryRefreshError)}
                onChange={handleAddNewFile}
                ref={fileInputRef}
                type="file"
              />

              {attachments.length > 0 ? (
                <ReviewMediaGallery
                  allowDelete={canManageAttachments && !isMutating}
                  deletingMediaId={deletingMediaId}
                  items={attachments}
                  onDeleteItem={handleDeleteItem}
                  reviewId={reviewId}
                />
              ) : files.length === 0 ? (
                <p className="text-xs text-muted-foreground py-2 italic">
                  {t("viewDialog.noMedia")}
                </p>
              ) : null}

              {/* Local pending/errored files queue */}
              {files.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-border/50">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground">
                      {t("viewDialog.uploadingFiles", { count: files.length })}
                    </span>
                    {files.some((f) => f.status !== "attached") && (
                      <Button
                        className="h-6 px-2 text-[11px]"
                        disabled={isMutating}
                        onClick={() => handleRetryAndContinue()}
                        size="sm"
                        type="button"
                      >
                        {isMutating ? (
                          <>
                            <Loader2 className="mr-1 size-2.5 animate-spin" />
                            {t("viewDialog.processing")}
                          </>
                        ) : (
                          t("viewDialog.continueUpload")
                        )}
                      </Button>
                    )}
                  </div>

                  <div className="space-y-2">
                    {files.map((item) => (
                      <div
                        className="flex items-center justify-between gap-3 rounded-md border border-border bg-background p-2 text-xs"
                        data-file-row={item.file.name}
                        key={item.localId}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative size-12 shrink-0 overflow-hidden rounded bg-muted/40 border border-border/60">
                            {item.isVideo ? (
                              <div className="flex size-full items-center justify-center bg-zinc-900 text-white">
                                <Film className="size-5" />
                              </div>
                            ) : (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                alt={item.file.name}
                                className="size-full object-cover"
                                src={item.previewUrl}
                              />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-foreground">
                              {item.file.name}
                            </p>
                            <p className="text-[10px] text-muted-foreground">
                              {(item.file.size / (1024 * 1024)).toFixed(2)} MB ·{" "}
                              {item.isVideo ? t("viewDialog.typeVideo") : t("viewDialog.typeImage")}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {item.status === "pending" && (
                            <span className="text-[11px] text-muted-foreground">{t("viewDialog.statusPending")}</span>
                          )}
                          {item.status === "uploading" && (
                            <span className="flex items-center gap-1 text-[11px] text-primary">
                              <Loader2 className="size-3 animate-spin" />
                              {t("viewDialog.statusUploading")}
                            </span>
                          )}
                          {item.status === "attaching" && (
                            <span className="flex items-center gap-1 text-[11px] text-primary">
                              <Loader2 className="size-3 animate-spin" />
                              {t("viewDialog.statusAttaching")}
                            </span>
                          )}
                          {item.status === "reconciling" && (
                            <span className="flex items-center gap-1 text-[11px] text-warning">
                              <Loader2 className="size-3 animate-spin" />
                              {t("viewDialog.statusReconciling")}
                            </span>
                          )}
                          {item.status === "attached" && (
                            <span className="flex items-center gap-1 text-[11px] text-success font-medium">
                              <CheckCircle2 className="size-3.5" />
                              {t("viewDialog.statusAttached")}
                            </span>
                          )}
                          {item.status === "error" && (
                            <div className="flex items-center gap-1.5">
                              <span
                                className="text-[11px] text-error truncate max-w-28"
                                title={item.error}
                              >
                                {item.failedStep === "reconcile"
                                  ? t("viewDialog.errorReconcile")
                                  : item.failedStep === "upload"
                                    ? t("viewDialog.errorUpload")
                                    : t("viewDialog.errorAttach")}
                              </span>
                              <Button
                                className="h-6 px-2 text-[10px]"
                                disabled={isMutating}
                                onClick={() => handleRetryAndContinue(item.localId)}
                                size="sm"
                                type="button"
                                variant="secondary"
                              >
                                <RefreshCw className="mr-1 size-2.5" />
                                {t("viewDialog.retryAndContinue")}
                              </Button>
                            </div>
                          )}

                          {!isMutating && item.status !== "attached" && (
                            <button
                              aria-label={t("viewDialog.removeFileAria")}
                              className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                              onClick={() => removeFile(item.localId)}
                              type="button"
                            >
                              <X className="size-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : null}

        <DialogFooter>
          {canReport ? (
            <Button type="button" size="sm" variant="ghost"
              disabled={reportedReviewId === reviewId || isMutating}
              onClick={() => setIsReportOpen(true)}>
              <Flag className="mr-1.5 size-3.5" />
              {reportedReviewId === reviewId ? t("viewDialog.reported") : t("viewDialog.reportReview")}
            </Button>
          ) : null}
          <Button
            disabled={isMutating}
            onClick={() => {
              resetAttachments();
              onOpenChange(false);
            }}
            type="button"
            variant="secondary"
          >
            {t("viewDialog.close")}
          </Button>
        </DialogFooter>
        <ReviewReportDialog
          key={reviewId}
          reviewId={reviewId}
          open={isReportOpen}
          onOpenChange={setIsReportOpen}
          onSuccess={() => setReportedReviewId(reviewId)}
        />
      </DialogContent>
    </Dialog>
  );
}
