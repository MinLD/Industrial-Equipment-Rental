"use client";

import Image from "next/image";
import { ImageOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { getReviewMediaAccess } from "@/services/review-service";
import { getReviewMediaPreviewUrl } from "@/utils/review";

type ReviewMediaImageProps = {
  reviewId: string;
  mediaId: string;
  previewUrl?: string;
  alt: string;
  className?: string;
  fill?: boolean;
  sizes?: string;
};

export function ReviewMediaImage(props: ReviewMediaImageProps) {
  return (
    <ResolvedReviewMediaImage
      key={`${props.reviewId}:${props.mediaId}:${props.previewUrl ?? ""}`}
      {...props}
    />
  );
}

function ResolvedReviewMediaImage({
  reviewId,
  mediaId,
  previewUrl,
  alt,
  className,
  fill = true,
  sizes = "80px",
}: ReviewMediaImageProps) {
  const t = useTranslations("reviews");
  const fallbackUrl = getReviewMediaPreviewUrl(previewUrl);
  const hasAccessEndpoint = Boolean(reviewId && mediaId);
  const [src, setSrc] = useState<string | null | undefined>(
    hasAccessEndpoint ? undefined : fallbackUrl || null,
  );
  const retried = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    if (hasAccessEndpoint) {
      void getReviewMediaAccess(reviewId, mediaId).then((url) => {
        if (!cancelled) setSrc(getReviewMediaPreviewUrl(url, true) || fallbackUrl || null);
      });
    }
    return () => {
      cancelled = true;
      mounted.current = false;
    };
  }, [reviewId, mediaId, hasAccessEndpoint, fallbackUrl]);

  async function handleError() {
    if (!hasAccessEndpoint || retried.current) {
      setSrc(null);
      return;
    }
    retried.current = true;
    const url = getReviewMediaPreviewUrl(
      await getReviewMediaAccess(reviewId, mediaId),
      true,
    );
    if (mounted.current) setSrc(url && url !== src ? url : null);
  }

  if (!src) {
    return (
      <span
        role="img"
        aria-label={src === undefined ? t("mediaImage.loadingAlt", { alt }) : t("mediaImage.failedAlt", { alt })}
        className={`${fill ? "absolute inset-0" : "flex min-h-[300px] w-full"} flex items-center justify-center bg-muted/30 ${src === undefined ? "animate-pulse" : ""}`}
      >
        {src === null ? <ImageOff className="size-5 text-muted-foreground" aria-hidden="true" /> : null}
      </span>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill={fill}
      width={fill ? undefined : 1200}
      height={fill ? undefined : 900}
      sizes={sizes}
      unoptimized
      onError={() => void handleError()}
      className={className}
    />
  );
}
