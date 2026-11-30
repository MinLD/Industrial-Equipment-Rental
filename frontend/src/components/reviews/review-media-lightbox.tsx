"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ReviewMediaImage } from "./review-media-image";

type ReviewMediaLightboxProps = {
  reviewId: string;
  mediaList: Array<{ mediaId: string; previewUrl: string }>;
  activeIndex: number | null;
  onClose: () => void;
  onNavigate: (newIndex: number) => void;
};

export function ReviewMediaLightbox({
  reviewId,
  mediaList,
  activeIndex,
  onClose,
  onNavigate,
}: ReviewMediaLightboxProps) {
  const t = useTranslations("reviews");
  if (activeIndex === null || !mediaList.length) return null;

  const currentMedia = mediaList[activeIndex];
  if (!currentMedia) return null;

  const hasPrev = activeIndex > 0;
  const hasNext = activeIndex < mediaList.length - 1;

  return (
    <Dialog open={activeIndex !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl border-none bg-black/90 p-2 text-white shadow-2xl backdrop-blur-md sm:p-4 [&>button]:hidden">
        <DialogTitle className="sr-only">{t("mediaLightbox.title")}</DialogTitle>
        <div className="relative flex flex-col items-center justify-center">
          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            className="absolute top-2 right-2 z-50 flex size-9 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/90 transition-colors"
            aria-label={t("mediaLightbox.closeAria")}
          >
            <X className="size-5" />
          </button>

          {/* Main image */}
          <div className="relative flex max-h-[80vh] min-h-[300px] w-full items-center justify-center overflow-hidden rounded-lg">
            <ReviewMediaImage
              reviewId={reviewId}
              mediaId={currentMedia.mediaId}
              previewUrl={currentMedia.previewUrl}
              alt={t("mediaLightbox.imageAlt")}
              fill={false}
              sizes="(max-width: 768px) 100vw, 900px"
              className="max-h-[80vh] w-auto max-w-full rounded-lg object-contain"
            />
          </div>

          {/* Navigation buttons */}
          {hasPrev ? (
            <button
              type="button"
              onClick={() => onNavigate(activeIndex - 1)}
              className="absolute left-2 top-1/2 -translate-y-1/2 z-40 flex size-10 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/90 transition-colors"
              aria-label={t("mediaLightbox.prevAria")}
            >
              <ChevronLeft className="size-6" />
            </button>
          ) : null}

          {hasNext ? (
            <button
              type="button"
              onClick={() => onNavigate(activeIndex + 1)}
              className="absolute right-2 top-1/2 -translate-y-1/2 z-40 flex size-10 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/90 transition-colors"
              aria-label={t("mediaLightbox.nextAria")}
            >
              <ChevronRight className="size-6" />
            </button>
          ) : null}

          {/* Image index counter */}
          <div className="mt-3 text-xs text-white/80">
            {activeIndex + 1} / {mediaList.length}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
