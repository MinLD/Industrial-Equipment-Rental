"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ImageOff, ZoomIn } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { getIntlLocale } from "@/i18n/locales";
import { getRentalEvidenceAccess } from "@/services/rental-evidence-service";
import { cn } from "@/utils/cn";

type EvidenceAccess = Awaited<ReturnType<typeof getRentalEvidenceAccess>>;

function isCurrentAccess(access?: EvidenceAccess) {
  return Boolean(access && Date.parse(access.expiresAtUtc) > Date.now());
}

function EvidenceImage({ itemId, mediaId, alt, enlarged = false, initialAccess, onReady }: {
  itemId: string;
  mediaId: string;
  alt: string;
  enlarged?: boolean;
  initialAccess?: EvidenceAccess;
  onReady?: (mediaId: string, access: EvidenceAccess) => void;
}) {
  const t = useTranslations("common.media");
  const tActions = useTranslations("common.actions");
  const [access, setAccess] = useState<EvidenceAccess | null>(() => isCurrentAccess(initialAccess) ? initialAccess! : null);
  const [loaded, setLoaded] = useState(() => isCurrentAccess(initialAccess));
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retried = useRef(false);

  useEffect(() => {
    // A loaded thumbnail already has a usable full-size URL. Reuse it when opening the image.
    if (attempt === 0 && isCurrentAccess(initialAccess)) return;
    const controller = new AbortController();
    void getRentalEvidenceAccess(itemId, mediaId, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setAccess(result); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [itemId, mediaId, attempt, initialAccess]);

  function reload() {
    setAccess(null);
    setLoaded(false);
    setFailed(false);
    setAttempt((value) => value + 1);
  }

  if (failed) {
    return (
      <div className="relative z-10 flex h-full min-h-24 flex-col items-center justify-center gap-1 p-1 text-xs">
        <ImageOff className="size-4" aria-label={t("imageLoadFailed")} />
        <Button className="h-6 px-1 text-[10px]" onClick={reload} type="button" variant="ghost">{tActions("retry")}</Button>
      </div>
    );
  }

  return (
    <div className="relative size-full">
      {!loaded && <Skeleton role="status" aria-label={t("loadingImage", { alt })} className="absolute inset-0 size-full rounded-none" />}
      {access && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          alt={alt}
          className={cn("size-full", enlarged ? "object-contain" : "object-cover", !loaded && "opacity-0")}
          src={access.url}
          onLoad={() => {
            setLoaded(true);
            onReady?.(mediaId, access);
          }}
          onError={() => {
            if (retried.current) { setFailed(true); return; }
            retried.current = true;
            reload();
          }}
        />
      )}
    </div>
  );
}

export function RentalEvidenceGallery({ itemId, mediaIds, title }: {
  itemId: string; mediaIds?: string[] | null; title?: string;
}) {
  const t = useTranslations("common.media");
  const locale = useLocale();
  const resolvedTitle = title ?? t("evidenceTitle");
  const [selected, setSelected] = useState<{ mediaId: string; access?: EvidenceAccess } | null>(null);
  // Keep private links only in this mounted gallery, scoped to their rental item.
  const loadedAccess = useRef(new Map<string, EvidenceAccess>());
  const rememberAccess = useCallback((mediaId: string, access: EvidenceAccess) => {
    loadedAccess.current.set(`${itemId}:${mediaId}`, access);
  }, [itemId]);
  const ids = [...new Set(mediaIds ?? [])];

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold">{resolvedTitle} ({ids.length})</p>
      {ids.length === 0 ? <p className="text-xs text-muted-foreground">{t("noImages")}</p> : (
        <div className="flex flex-wrap gap-2">
          {ids.map((mediaId, index) => (
            <div className="relative size-24 overflow-hidden rounded-lg border border-border bg-muted/30" key={`${itemId}:${mediaId}`}>
              <EvidenceImage itemId={itemId} mediaId={mediaId} alt={`${resolvedTitle} ${index + 1}`} onReady={rememberAccess} />
              <button
                aria-label={t("zoomEvidenceAriaLabel", {
                  title: resolvedTitle.toLocaleLowerCase(getIntlLocale(locale)),
                  index: index + 1,
                })}
                className="absolute inset-0 cursor-zoom-in rounded-lg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                onClick={() => setSelected({ mediaId, access: loadedAccess.current.get(`${itemId}:${mediaId}`) })}
                type="button"
              >
                <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 rounded-tl bg-black/60 p-1.5 text-white">
                  <ZoomIn className="size-4" />
                </span>
              </button>
            </div>
          ))}
        </div>
      )}
      <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-4xl">
          <DialogHeader className="shrink-0 pr-6">
            <DialogTitle>{resolvedTitle}</DialogTitle>
            <DialogDescription>{t("equipmentConditionDescription")}</DialogDescription>
          </DialogHeader>
          <div className="h-[min(65dvh,640px)] min-h-48 overflow-hidden rounded-md bg-muted/30">
            {selected && <EvidenceImage
              key={`${itemId}:${selected.mediaId}`}
              itemId={itemId}
              mediaId={selected.mediaId}
              alt={resolvedTitle}
              enlarged
              initialAccess={selected.access}
              onReady={rememberAccess}
            />}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
