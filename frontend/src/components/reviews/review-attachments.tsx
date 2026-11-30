"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ApiError } from "@/services/api-error";
import { getReviewMedia } from "@/services/review-attachment-service";
import type { ReviewMediaItem } from "@/types/reviews";
import { Button } from "@/components/ui/button";
import { ReviewMediaGallery } from "./review-media-gallery";

export function ReviewAttachments({ reviewId }: { reviewId: string }) {
  const t = useTranslations("reviews");
  const [media, setMedia] = useState<ReviewMediaItem[]>([]);
  const [errorKey, setErrorKey] = useState<"loginToView" | "loadError" | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!reviewId) return;
    const controller = new AbortController();
    void getReviewMedia(reviewId, { signal: controller.signal })
      .then((items) => {
        if (!controller.signal.aborted) {
          setMedia(items);
          setErrorKey(null);
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setErrorKey(error instanceof ApiError && error.status === 401
            ? "loginToView"
            : "loadError");
        }
      });
    return () => controller.abort();
  }, [reviewId, attempt]);

  if (errorKey) {
    return (
      <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground" role="status">
        <span>{t(`attachments.${errorKey}`)}</span>
        <Button type="button" size="sm" variant="ghost" onClick={() => setAttempt((value) => value + 1)}>
          {t("attachments.reloadImages")}
        </Button>
      </div>
    );
  }
  return media.length ? (
    <div className="mt-4"><ReviewMediaGallery reviewId={reviewId} items={media} /></div>
  ) : null;
}
