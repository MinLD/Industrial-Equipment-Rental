"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  AlertCircle,
  CheckCircle2,
  Film,
  Loader2,
  RefreshCw,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  countUnicodeScalars,
  REVIEW_MAX_COMMENT_SCALARS,
} from "@/lib/validations/reviews";
import { createReview } from "@/services/review-attachment-service";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TextareaField } from "@/components/forms/textarea-field";
import { RatingStars } from "./rating-stars";
import {
  MAX_REVIEW_ATTACHMENTS,
  useReviewAttachments,
} from "./use-review-attachments";

type ReviewCreateDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: string;
  itemId: string;
  itemName: string;
  onCreated?: (reviewId: string) => void;
  onRefresh?: () => void | Promise<void>;
  onSuccess?: () => void;
  renderTargetSelector?: (disabled: boolean) => ReactNode;
};

export function ReviewCreateDialog({
  open,
  onOpenChange,
  orderId,
  itemId,
  itemName,
  onCreated,
  onRefresh,
  onSuccess,
  renderTargetSelector,
}: ReviewCreateDialogProps) {
  const t = useTranslations("reviews");
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState<string>("");
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdReviewId, setCreatedReviewId] = useState<string | null>(null);
  const [currentEtag, setCurrentEtag] = useState<string | null>(null);

  // Session tracking bound to (orderId, itemId)
  const currentSessionKeyRef = useRef<string>(`${orderId}:${itemId}`);

  // Idempotency state for create review POST
  const reviewIdempotencyKeyRef = useRef<string>(crypto.randomUUID());
  const lastSubmittedPayloadRef = useRef<{ rating: number; comment: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    files,
    isMutating,
    validationError,
    addFiles,
    removeFile,
    reset: resetAttachments,
    resumeQueue,
    clearValidationError,
  } = useReviewAttachments({
    sessionId: `${orderId}:${itemId}`,
    onEtagUpdate: (newEtag) => setCurrentEtag(newEtag),
  });

  const resetForm = useCallback(() => {
    resetAttachments();
    setRating(5);
    setComment("");
    setReviewError(null);
    setIsSubmitting(false);
    setCreatedReviewId(null);
    setCurrentEtag(null);
    reviewIdempotencyKeyRef.current = crypto.randomUUID();
    lastSubmittedPayloadRef.current = null;
  }, [resetAttachments]);

  // Khi thay đổi item/order, kết thúc phiên cũ và bắt đầu phiên mới
  useEffect(() => {
    const newKey = `${orderId}:${itemId}`;
    if (currentSessionKeyRef.current !== newKey) {
      currentSessionKeyRef.current = newKey;
      resetForm();
    }
  }, [orderId, itemId, resetForm]);

  // Hoàn tất thành công hoàn toàn
  const handleCompleteSuccess = () => {
    onOpenChange(false);
    resetForm();
    onSuccess?.();
  };

  // Đóng chủ động (Cancel/Complete, Escape, click ngoài)
  const handleCloseManual = () => {
    if (isSubmitting || isMutating) return;

    const hasUnfinishedFiles = files.some((f) => f.status !== "attached");
    if (createdReviewId && hasUnfinishedFiles) {
      toast.info(t("createDialog.savedUnfinishedToast"));
    }

    onOpenChange(false);
    resetForm();
    if (createdReviewId) onSuccess?.();
  };

  const currentCommentScalars = countUnicodeScalars(comment);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files;
    if (!selected || selected.length === 0) return;
    clearValidationError();
    setReviewError(null);
    await addFiles(selected);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async () => {
    if (isSubmitting || isMutating) return;
    clearValidationError();
    setReviewError(null);

    if (rating < 1 || rating > 5) {
      setReviewError(t("createDialog.ratingRequired"));
      return;
    }

    if (currentCommentScalars > REVIEW_MAX_COMMENT_SCALARS) {
      setReviewError(t("createDialog.commentMaxError", { max: REVIEW_MAX_COMMENT_SCALARS }));
      return;
    }

    setIsSubmitting(true);

    try {
      let activeReviewId = createdReviewId;
      let activeEtag = currentEtag;

      // Bước 1: POST tạo review nếu chưa tạo
      if (!activeReviewId) {
        const trimmedComment = comment.trim();
        const lastPayload = lastSubmittedPayloadRef.current;

        if (
          !lastPayload ||
          lastPayload.rating !== rating ||
          lastPayload.comment !== trimmedComment
        ) {
          reviewIdempotencyKeyRef.current = crypto.randomUUID();
          lastSubmittedPayloadRef.current = { rating, comment: trimmedComment };
        }

        try {
          const createRes = await createReview(
            {
              orderId,
              itemId,
              rating,
              comment: trimmedComment || undefined,
            },
            reviewIdempotencyKeyRef.current,
          );

          activeReviewId = createRes.reviewId;
          activeEtag = createRes.etag;

          setCreatedReviewId(activeReviewId);
          setCurrentEtag(activeEtag);

          onCreated?.(activeReviewId);

          // Background refresh with rejection handling
          if (onRefresh) {
            Promise.resolve(onRefresh()).catch((err) => {
              console.warn("Background refresh failed after review creation:", err);
            });
          }
        } catch (postErr) {
          const errMsg =
            postErr instanceof Error ? postErr.message : t("createDialog.createFailed");

          if (errMsg.includes("REVIEW_ALREADY_EXISTS")) {
            if (onRefresh) {
              Promise.resolve(onRefresh()).catch((err) => {
                console.warn("Background refresh failed:", err);
              });
            }
            setReviewError(t("createDialog.alreadyExists"));
            return;
          }

          setReviewError(errMsg);
          return;
        }
      }

      // Bước 2: Upload và đính kèm tuần tự các tệp
      if (activeReviewId && activeEtag && files.length > 0) {
        const queueRes = await resumeQueue(activeReviewId, activeEtag);
        activeEtag = queueRes.finalEtag;
        setCurrentEtag(activeEtag);

        if (!queueRes.success) {
          setReviewError(t("createDialog.savedPartialError"));
          return;
        }
      }

      handleCompleteSuccess();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRetryAndContinue = async (localId?: string) => {
    if (!createdReviewId || !currentEtag || isMutating || isSubmitting) return;
    setReviewError(null);
    clearValidationError();
    const res = await resumeQueue(createdReviewId, currentEtag, localId);
    setCurrentEtag(res.finalEtag);

    // If all files are now attached, finish successfully
    if (res.success && res.allAttached) {
      handleCompleteSuccess();
    } else if (!res.success) {
      setReviewError(t("createDialog.retryPartialError"));
    }
  };

  const hasUnattachedFiles = files.some((f) => f.status !== "attached");

  return (
    <Dialog
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          handleCloseManual();
        }
      }}
      open={open}
    >
      <DialogContent
        className="flex max-h-[90dvh] flex-col overflow-hidden p-0 sm:max-w-lg"
        onEscapeKeyDown={(e) => {
          if (isSubmitting || isMutating) {
            e.preventDefault();
          }
        }}
        onPointerDownOutside={(e) => {
          if (isSubmitting || isMutating) {
            e.preventDefault();
          }
        }}
      >
        <DialogHeader className="shrink-0 px-6 pt-6 pr-12">
          <DialogTitle>{t("createDialog.title")}</DialogTitle>
          <DialogDescription>
            {t("createDialog.descriptionBefore")}<strong>{itemName}</strong>{t("createDialog.descriptionAfter")}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-2">
          {renderTargetSelector?.(isSubmitting || isMutating || Boolean(createdReviewId))}
          {validationError && (
            <div className="flex items-start gap-2 rounded-md bg-warning/10 p-2.5 text-xs text-foreground border border-warning/30">
              <AlertCircle className="size-4 shrink-0 text-warning mt-0.5" />
              <span>{validationError}</span>
            </div>
          )}

          {reviewError && !createdReviewId && (
            <div className="flex items-start gap-2 rounded-md bg-error/10 p-2.5 text-xs text-foreground border border-error/30">
              <AlertCircle className="size-4 shrink-0 text-error mt-0.5" />
              <span>{reviewError}</span>
            </div>
          )}

          {createdReviewId && (
            <div className="flex items-start gap-2 rounded-md bg-success/10 p-2.5 text-xs text-foreground border border-success/30">
              <CheckCircle2 className="size-4 shrink-0 text-success mt-0.5" />
              <div>
                <p className="font-semibold">{t("createDialog.savedBannerTitle")}</p>
                {hasUnattachedFiles && (
                  <p className="mt-0.5 text-[11px] text-foreground">
                    {t("createDialog.savedBannerUnfinished")}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* 1. Rating */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">
              {t("createDialog.qualityLabel")} <span className="text-error">*</span>
            </label>
            <div className="flex items-center gap-3">
              <RatingStars
                disabled={isSubmitting || Boolean(createdReviewId)}
                interactive
                onRatingChange={setRating}
                size="xl"
                rating={rating}
              />
              <span className="text-xs font-medium text-muted-foreground">
                {rating === 5 && t("createDialog.rating5")}
                {rating === 4 && t("createDialog.rating4")}
                {rating === 3 && t("createDialog.rating3")}
                {rating === 2 && t("createDialog.rating2")}
                {rating === 1 && t("createDialog.rating1")}
              </span>
            </div>
          </div>

          {/* 2. Comment */}
          <div>
            <TextareaField
              characterCount={currentCommentScalars}
              characterLimit={REVIEW_MAX_COMMENT_SCALARS}
              className="min-h-24 resize-none text-xs"
              disabled={isSubmitting || Boolean(createdReviewId)}
              error={currentCommentScalars > REVIEW_MAX_COMMENT_SCALARS ? t("createDialog.commentMaxFieldError", { max: REVIEW_MAX_COMMENT_SCALARS }) : undefined}
              id="review-comment"
              label={t("createDialog.commentLabel")}
              maxLength={REVIEW_MAX_COMMENT_SCALARS * 2}
              onChange={(e) => setComment(e.target.value)}
              placeholder={t("createDialog.commentPlaceholder")}
              value={comment}
            />
          </div>

          {/* 3. Media selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-foreground">
                {t("createDialog.mediaLabel")}
              </label>
              <span className="text-[11px] text-muted-foreground">
                {t("createDialog.mediaCounter", { count: files.length, max: MAX_REVIEW_ATTACHMENTS })}
              </span>
            </div>

            <p className="text-[11px] text-muted-foreground">
              {t("createDialog.mediaHint")}
            </p>

            <input
              accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
              className="hidden"
              data-testid="review-create-file-input"
              disabled={isSubmitting || isMutating || files.length >= MAX_REVIEW_ATTACHMENTS}
              multiple
              onChange={handleFileSelect}
              ref={fileInputRef}
              type="file"
            />

            {!createdReviewId && files.length < MAX_REVIEW_ATTACHMENTS && (
              <button
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/20 py-3 text-xs text-muted-foreground transition-colors hover:border-primary hover:bg-muted/40 hover:text-foreground disabled:opacity-50"
                disabled={isSubmitting || isMutating}
                onClick={() => fileInputRef.current?.click()}
                type="button"
              >
                <UploadCloud className="size-4" />
                <span>{t("createDialog.selectFiles")}</span>
              </button>
            )}

            {/* General continue button if review is created and has unattached files */}
            {createdReviewId && hasUnattachedFiles && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/20 bg-hover-accent p-2.5">
                <span className="text-xs text-foreground">
                  {t("createDialog.remainingFiles", { count: files.filter((f) => f.status !== "attached").length })}
                </span>
                <Button
                  disabled={isSubmitting || isMutating}
                  onClick={() => handleRetryAndContinue()}
                  size="sm"
                  type="button"
                >
                  {isMutating ? (
                    <>
                      <Loader2 className="mr-1.5 size-3 animate-spin" />
                      {t("createDialog.processing")}
                    </>
                  ) : (
                    t("createDialog.continueUpload")
                  )}
                </Button>
              </div>
            )}

            {/* Files list */}
            {files.length > 0 && (
              <div className="space-y-2 pt-1">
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
                          {item.isVideo ? t("createDialog.typeVideo") : t("createDialog.typeImage")}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.status === "pending" && (
                        <span className="text-[11px] text-muted-foreground">{t("createDialog.statusPending")}</span>
                      )}
                      {item.status === "uploading" && (
                        <span className="flex items-center gap-1 text-[11px] text-primary">
                          <Loader2 className="size-3 animate-spin" />
                          {t("createDialog.statusUploading")}
                        </span>
                      )}
                      {item.status === "attaching" && (
                        <span className="flex items-center gap-1 text-[11px] text-primary">
                          <Loader2 className="size-3 animate-spin" />
                          {t("createDialog.statusAttaching")}
                        </span>
                      )}
                      {item.status === "reconciling" && (
                        <span className="flex items-center gap-1 text-[11px] text-warning">
                          <Loader2 className="size-3 animate-spin" />
                          {t("createDialog.statusReconciling")}
                        </span>
                      )}
                      {item.status === "attached" && (
                        <span className="flex items-center gap-1 text-[11px] text-success font-medium">
                          <CheckCircle2 className="size-3.5" />
                          {t("createDialog.statusAttached")}
                        </span>
                      )}
                      {item.status === "error" && (
                        <div className="flex items-center gap-1.5">
                          <span
                            className="text-[11px] text-error truncate max-w-28"
                            title={item.error}
                          >
                            {item.failedStep === "reconcile"
                              ? t("createDialog.errorReconcile")
                              : item.failedStep === "upload"
                                ? t("createDialog.errorUpload")
                                : t("createDialog.errorAttach")}
                          </span>
                          {createdReviewId && (
                            <Button
                              className="h-6 px-2 text-[10px]"
                              disabled={isSubmitting || isMutating}
                              onClick={() => handleRetryAndContinue(item.localId)}
                              size="sm"
                              type="button"
                              variant="secondary"
                            >
                              <RefreshCw className="mr-1 size-2.5" />
                              {t("createDialog.retryAndContinue")}
                            </Button>
                          )}
                        </div>
                      )}

                      {!isSubmitting && !isMutating && item.status !== "attached" && (
                        <button
                          aria-label={t("createDialog.removeFileAria")}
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
            )}
          </div>
        </div>

        <DialogFooter className="shrink-0 border-t border-border px-6 py-4">
          <Button
            disabled={isSubmitting || isMutating}
            onClick={handleCloseManual}
            type="button"
            variant="secondary"
          >
            {createdReviewId ? t("createDialog.done") : t("createDialog.cancel")}
          </Button>
          {!createdReviewId && (
            <Button
              disabled={isSubmitting || isMutating}
              onClick={handleSubmit}
              type="button"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 size-3.5 animate-spin" />
                  {t("createDialog.submitting")}
                </>
              ) : (
                t("createDialog.submit")
              )}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
