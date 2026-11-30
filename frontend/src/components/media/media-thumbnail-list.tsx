"use client";

import { useState } from "react";
import { ExternalLink, Image as ImageIcon, ZoomIn } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/utils/cn";
import { RentalEvidenceGallery } from "./rental-evidence-gallery";

type MediaThumbnailListProps = {
  itemId?: string;
  mediaIds?: string[] | null;
  title?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
};

export function MediaThumbnailList({
  itemId,
  mediaIds,
  title,
  size = "md",
  className,
}: MediaThumbnailListProps) {
  const t = useTranslations("common.media");
  const tActions = useTranslations("common.actions");
  const [selectedMediaUrl, setSelectedMediaUrl] = useState<string | null>(null);

  if (!mediaIds || mediaIds.length === 0) {
    return null;
  }

  if (itemId) return <RentalEvidenceGallery itemId={itemId} mediaIds={mediaIds} title={title} />;

  const sizeClasses = {
    sm: "size-12",
    md: "size-16",
    lg: "size-20",
  }[size];

  return (
    <div className={cn("space-y-1.5", className)}>
      {title && (
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
          <ImageIcon className="size-3.5 text-primary" />
          {title} ({mediaIds.length}):
        </span>
      )}

      <div className="flex flex-wrap gap-2">
        {mediaIds.map((mediaId, idx) => {
          const mediaUrl = `/api/v1/media/${encodeURIComponent(mediaId)}/content`;
          return (
            <div
              className={cn(
                "group relative overflow-hidden rounded-lg border border-border bg-muted/40 shadow-2xs hover:border-primary/50 transition-all",
                sizeClasses,
              )}
              key={mediaId}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt={t("attachmentAlt", { index: idx + 1 })}
                className="size-full object-cover transition-transform group-hover:scale-105"
                loading="lazy"
                src={mediaUrl}
              />

              {/* Hover overlay with zoom */}
              <button
                aria-label={t("zoomImageAriaLabel", { index: idx + 1 })}
                className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all hover:bg-black/35 group-hover:opacity-100 cursor-pointer"
                onClick={() => setSelectedMediaUrl(mediaUrl)}
                type="button"
              >
                <ZoomIn className="size-4 text-white drop-shadow-md" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Lightbox Preview Dialog */}
      <Dialog
        onOpenChange={(open) => {
          if (!open) setSelectedMediaUrl(null);
        }}
        open={Boolean(selectedMediaUrl)}
      >
        <DialogContent className="max-w-[90vw] max-h-[90vh] p-3 bg-black/90 border-zinc-800 text-white flex flex-col items-center justify-center">
          <DialogTitle className="sr-only">{t("detailImageTitle")}</DialogTitle>
          <DialogDescription className="sr-only">
            {t("detailImageDescription")}
          </DialogDescription>
          {selectedMediaUrl && (
            <div className="relative flex flex-col size-full items-center justify-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt={t("enlargedImageAlt")}
                className="max-h-[80vh] max-w-[85vw] object-contain rounded"
                src={selectedMediaUrl}
              />
              <a
                className="inline-flex items-center gap-1.5 text-xs text-white/80 hover:text-white underline pt-1"
                href={selectedMediaUrl}
                rel="noopener noreferrer"
                target="_blank"
              >
                <ExternalLink className="size-3.5" />
                <span>{tActions("openInNewTab")}</span>
              </a>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
