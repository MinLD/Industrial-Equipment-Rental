"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { AlertCircle, Film, Loader2, Trash2, ZoomIn, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { getMediaAccess } from "@/services/review-attachment-service";
import type { ReviewMediaItem, MediaAccess } from "@/types/reviews";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

type ReviewMediaGalleryProps = {
  reviewId: string;
  items: ReviewMediaItem[];
  allowDelete?: boolean;
  onDeleteItem?: (item: ReviewMediaItem) => Promise<void> | void;
  deletingMediaId?: string | null;
};

type LoadedMediaState = {
  url: string;
  expiresAtUtc: string;
  loading: boolean;
  error: string | null;
  codecError?: boolean;
  autoRetryCount: number;
};

export function ReviewMediaGallery({
  reviewId,
  items,
  allowDelete = false,
  onDeleteItem,
  deletingMediaId,
}: ReviewMediaGalleryProps) {
  const t = useTranslations("reviews");
  const [mediaStates, setMediaStates] = useState<Record<string, LoadedMediaState>>({});
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  // Deduplicate in-flight fetch promises
  const inFlightRef = useRef<Partial<Record<string, Promise<MediaAccess>>>>({});

  // Reset state when reviewId changes so previous review's URLs are never retained
  useEffect(() => {
    setMediaStates({});
    setSelectedImage(null);
    inFlightRef.current = {};
  }, [reviewId]);

  const isExpiringSoon = (expiresAtUtc?: string) => {
    if (!expiresAtUtc) return true;
    const expiry = Date.parse(expiresAtUtc);
    if (Number.isNaN(expiry)) return true;
    return expiry - Date.now() < 10_000; // < 10s
  };

  const fetchAccessUrl = useCallback(
    async (
      mediaId: string,
      options?: { isAutoRetry?: boolean; autoRetryCount?: number },
    ) => {
      const currentAutoRetry = options?.autoRetryCount ?? 0;

      // Deduplicate request if already running
      const runningPromise = inFlightRef.current[mediaId];
      if (runningPromise) {
        try {
          await runningPromise;
          return;
        } catch {
          // Handled in original caller
        }
      }

      setMediaStates((prev) => ({
        ...prev,
        [mediaId]: {
          url: prev[mediaId]?.url ?? "",
          expiresAtUtc: prev[mediaId]?.expiresAtUtc ?? "",
          loading: true,
          error: null,
          codecError: false,
          autoRetryCount: currentAutoRetry,
        },
      }));

      const fetchPromise = getMediaAccess(reviewId, mediaId);
      inFlightRef.current[mediaId] = fetchPromise;

      try {
        const access = await fetchPromise;
        setMediaStates((prev) => ({
          ...prev,
          [mediaId]: {
            url: access.url,
            expiresAtUtc: access.expiresAtUtc,
            loading: false,
            error: null,
            codecError: false,
            autoRetryCount: currentAutoRetry,
          },
        }));
      } catch (err) {
        setMediaStates((prev) => ({
          ...prev,
          [mediaId]: {
            url: "",
            expiresAtUtc: "",
            loading: false,
            error: err instanceof Error ? err.message : t("mediaGallery.loadMediaError"),
            codecError: false,
            autoRetryCount: currentAutoRetry,
          },
        }));
      } finally {
        delete inFlightRef.current[mediaId];
      }
    },
    [reviewId, t],
  );

  useEffect(() => {
    for (const item of items) {
      const state = mediaStates[item.mediaId];
      if (!state || (!state.loading && !state.error && isExpiringSoon(state.expiresAtUtc))) {
        void fetchAccessUrl(item.mediaId);
      }
    }
  }, [items, mediaStates, fetchAccessUrl]);

  const handleManualRetry = (mediaId: string) => {
    // Reset autoRetryCount to 0 to start a new finite retry cycle
    void fetchAccessUrl(mediaId, { isAutoRetry: false, autoRetryCount: 0 });
  };

  const handleImageError = (mediaId: string) => {
    const currentState = mediaStates[mediaId];
    const retryCount = currentState?.autoRetryCount ?? 0;

    // Retry once automatically
    if (retryCount < 1) {
      void fetchAccessUrl(mediaId, { isAutoRetry: true, autoRetryCount: retryCount + 1 });
      return;
    }

    // Finite retry exhausted: stop calling access endpoint, show error and manual retry button
    setMediaStates((prev) => ({
      ...prev,
      [mediaId]: {
        ...(prev[mediaId] ?? {
          url: "",
          expiresAtUtc: "",
          loading: false,
          error: null,
          autoRetryCount: 1,
        }),
        loading: false,
        error: t("mediaGallery.displayImageError"),
      },
    }));
  };

  const handleVideoError = (
    item: ReviewMediaItem,
    e: React.SyntheticEvent<HTMLVideoElement, Event>,
  ) => {
    const videoEl = e.currentTarget;
    const mediaErr = videoEl.error;
    const currentState = mediaStates[item.mediaId];
    const retryCount = currentState?.autoRetryCount ?? 0;

    // Retry once automatically
    if (retryCount < 1) {
      void fetchAccessUrl(item.mediaId, { isAutoRetry: true, autoRetryCount: retryCount + 1 });
      return;
    }

    // Auto retry exhausted: classify error
    if (mediaErr) {
      // Decode or unsupported source/codec
      if (
        mediaErr.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED ||
        mediaErr.code === MediaError.MEDIA_ERR_DECODE
      ) {
        setMediaStates((prev) => ({
          ...prev,
          [item.mediaId]: {
            ...(prev[item.mediaId] ?? {
              url: "",
              expiresAtUtc: "",
              loading: false,
              error: null,
              autoRetryCount: 1,
            }),
            loading: false,
            codecError: true,
            error: null,
          },
        }));
        return;
      }

      // Network error is NOT a codec error
      if (mediaErr.code === MediaError.MEDIA_ERR_NETWORK) {
        setMediaStates((prev) => ({
          ...prev,
          [item.mediaId]: {
            ...(prev[item.mediaId] ?? {
              url: "",
              expiresAtUtc: "",
              loading: false,
              error: null,
              autoRetryCount: 1,
            }),
            loading: false,
            codecError: false,
            error: t("mediaGallery.videoNetworkError"),
          },
        }));
        return;
      }
    }

    // General fallback
    setMediaStates((prev) => ({
      ...prev,
      [item.mediaId]: {
        ...(prev[item.mediaId] ?? {
          url: "",
          expiresAtUtc: "",
          loading: false,
          error: null,
          autoRetryCount: 1,
        }),
        loading: false,
        codecError: false,
        error: t("mediaGallery.videoPlayError"),
      },
    }));
  };

  if (!items.length) {
    return null;
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {items.map((item) => {
          const state = mediaStates[item.mediaId];
          const isVideo =
            item.mediaType === "video/mp4" ||
            item.mediaType === "video/webm" ||
            item.mediaType.startsWith("video/");
          const isDeleting = deletingMediaId === item.mediaId;

          return (
            <div
              className="group relative flex flex-col overflow-hidden rounded-lg border border-border bg-muted/30"
              key={item.mediaId}
            >
              <div className="relative aspect-video w-full overflow-hidden bg-black/5 flex items-center justify-center">
                {state?.loading ? (
                  <div className="flex flex-col items-center gap-1.5 text-xs text-muted-foreground p-3">
                    <Loader2 className="size-5 animate-spin text-primary" />
                    <span>{t("mediaGallery.loading")}</span>
                  </div>
                ) : state?.error ? (
                  <div className="flex flex-col items-center gap-1 p-2 text-center text-xs text-rose-600">
                    <AlertCircle className="size-4 shrink-0" />
                    <span className="line-clamp-2">{state.error}</span>
                    <button
                      className="inline-flex items-center gap-1 text-[11px] font-medium underline hover:text-rose-800 cursor-pointer"
                      onClick={() => handleManualRetry(item.mediaId)}
                      type="button"
                    >
                      <RefreshCw className="size-2.5" />
                      <span>{t("mediaGallery.retry")}</span>
                    </button>
                  </div>
                ) : isVideo ? (
                  <div className="relative size-full flex flex-col items-center justify-center">
                    {state?.codecError ? (
                      <div className="flex flex-col items-center gap-1 p-2 text-center text-xs text-amber-800 bg-amber-50 size-full justify-center">
                        <AlertCircle className="size-4 shrink-0 text-amber-600" />
                        <span className="font-semibold text-[11px]">{t("mediaGallery.unsupportedCodecTitle")}</span>
                        <span className="text-[10px] text-muted-foreground line-clamp-2">
                          {t("mediaGallery.unsupportedCodecDesc")}
                        </span>
                        <button
                          className="mt-0.5 inline-flex items-center gap-1 text-[10px] underline hover:text-amber-900 cursor-pointer"
                          onClick={() => handleManualRetry(item.mediaId)}
                          type="button"
                        >
                          <RefreshCw className="size-2.5" />
                          <span>{t("mediaGallery.retry")}</span>
                        </button>
                      </div>
                    ) : (
                      <video
                        className="size-full object-contain"
                        controls
                        onError={(e) => handleVideoError(item, e)}
                        playsInline
                        preload="metadata"
                        src={state?.url}
                      >
                        {t("mediaGallery.videoUnsupported")}
                      </video>
                    )}
                    <span className="pointer-events-none absolute left-1.5 top-1.5 flex items-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-xs">
                      <Film className="size-3" />
                      {t("mediaGallery.videoBadge")}
                    </span>
                  </div>
                ) : (
                  <div className="relative size-full">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      alt={t("mediaGallery.attachmentAlt")}
                      className="size-full object-cover transition-transform group-hover:scale-105"
                      onError={() => handleImageError(item.mediaId)}
                      src={state?.url}
                    />
                    <button
                      aria-label={t("mediaGallery.zoomAria")}
                      className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all hover:bg-black/30 group-hover:opacity-100"
                      onClick={() => setSelectedImage(state?.url ?? null)}
                      type="button"
                    >
                      <ZoomIn className="size-6 text-white drop-shadow-md" />
                    </button>
                  </div>
                )}

                {allowDelete && onDeleteItem && (
                  <Button
                    aria-label={t("mediaGallery.deleteAria")}
                    className="absolute right-1.5 top-1.5 size-7 p-0 shadow-sm border-rose-300 text-rose-600 hover:bg-rose-50"
                    disabled={isDeleting}
                    onClick={() => onDeleteItem(item)}
                    size="sm"
                    type="button"
                    variant="secondary"
                  >
                    {isDeleting ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="size-3.5" />
                    )}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Accessible Lightbox using Dialog primitive with Escape and focus trap */}
      <Dialog
        onOpenChange={(open) => {
          if (!open) setSelectedImage(null);
        }}
        open={Boolean(selectedImage)}
      >
        <DialogContent className="max-w-[90vw] max-h-[90vh] p-2 bg-black/90 border-zinc-800 text-white flex flex-col items-center justify-center">
          <DialogTitle className="sr-only">{t("mediaGallery.lightboxTitle")}</DialogTitle>
          <DialogDescription className="sr-only">
            {t("mediaGallery.lightboxDescription")}
          </DialogDescription>
          {selectedImage && (
            <div className="relative flex size-full items-center justify-center overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt={t("mediaGallery.lightboxAlt")}
                className="max-h-[85vh] max-w-[85vw] object-contain rounded"
                src={selectedImage}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
