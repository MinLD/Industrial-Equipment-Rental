"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ImageOff, ZoomIn } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { getIntlLocale } from "@/i18n/locales";
import { loadRentalEvidenceAccess, type RentalEvidenceResult } from "@/services/rental-evidence-service";
import { cn } from "@/utils/cn";

function isExpired(result?: RentalEvidenceResult) {
  return result && "expiresAtUtc" in result && Date.parse(result.expiresAtUtc) <= Date.now();
}

function EvidenceImage({ result, alt, enlarged = false, onRetry }: {
  result?: RentalEvidenceResult;
  alt: string;
  enlarged?: boolean;
  onRetry: () => void;
}) {
  const t = useTranslations("common.media");
  const tActions = useTranslations("common.actions");
  const [loadedUrl, setLoadedUrl] = useState<string>();
  const [failedUrl, setFailedUrl] = useState<string>();
  const retried = useRef(false);
  const access = result && "url" in result ? result : undefined;
  const loaded = Boolean(access && loadedUrl === access.url);
  const failed = Boolean(result && ("status" in result || failedUrl === access?.url && failedUrl !== undefined));

  if (failed) {
    return (
      <div className="relative z-10 flex h-full min-h-24 flex-col items-center justify-center gap-1 p-1 text-xs">
        <ImageOff className="size-4" aria-label={t("imageLoadFailed")} />
        <Button
          className="h-6 px-1 text-[10px]"
          onClick={() => {
            retried.current = false;
            setFailedUrl(undefined);
            onRetry();
          }}
          type="button"
          variant="ghost"
        >
          {tActions("retry")}
        </Button>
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
          onLoad={() => setLoadedUrl(access.url)}
          onError={() => {
            if (retried.current) { setFailedUrl(access.url); return; }
            retried.current = true;
            onRetry();
          }}
        />
      )}
    </div>
  );
}

export function RentalEvidenceGallery({ itemId, mediaIds, title }: {
  itemId: string; mediaIds?: string[] | null; title?: string;
}) {
  const ids = [...new Set(mediaIds ?? [])];
  return <EvidenceGallery key={JSON.stringify([itemId, ids])} itemId={itemId} idList={ids.join(",")} title={title} />;
}

function EvidenceGallery({ itemId, idList, title }: { itemId: string; idList: string; title?: string }) {
  const t = useTranslations("common.media");
  const locale = useLocale();
  const resolvedTitle = title ?? t("evidenceTitle");
  const ids = idList ? idList.split(",") : [];
  const [selected, setSelected] = useState<string | null>(null);
  const [results, setResults] = useState(new Map<string, RentalEvidenceResult>());
  const controller = useRef<AbortController | null>(null);
  const receive = useCallback((entries: RentalEvidenceResult[]) => {
    setResults((previous) => {
      const next = new Map(previous);
      for (const entry of entries) next.set(entry.mediaId, entry);
      return next;
    });
  }, []);

  useEffect(() => {
    const request = new AbortController();
    controller.current = request;
    if (idList) {
      void loadRentalEvidenceAccess(itemId, idList.split(","), request.signal, receive);
    }
    return () => request.abort();
  }, [itemId, idList, receive]);

  function reload(mediaId: string) {
    const request = controller.current;
    if (!request || request.signal.aborted) return;
    setResults((previous) => {
      const next = new Map(previous);
      next.delete(mediaId);
      return next;
    });
    void loadRentalEvidenceAccess(itemId, [mediaId], request.signal, receive);
  }

  function openImage(mediaId: string) {
    if (isExpired(results.get(mediaId))) reload(mediaId);
    setSelected(mediaId);
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold">{resolvedTitle} ({ids.length})</p>
      {ids.length === 0 ? <p className="text-xs text-muted-foreground">{t("noImages")}</p> : (
        <div className="flex flex-wrap gap-2">
          {ids.map((mediaId, index) => (
            <div className="relative size-24 overflow-hidden rounded-lg border border-border bg-muted/30" key={`${itemId}:${mediaId}`}>
              <EvidenceImage result={results.get(mediaId)} alt={`${resolvedTitle} ${index + 1}`} onRetry={() => reload(mediaId)} />
              <button
                aria-label={t("zoomEvidenceAriaLabel", {
                  title: resolvedTitle.toLocaleLowerCase(getIntlLocale(locale)),
                  index: index + 1,
                })}
                className="absolute inset-0 cursor-zoom-in rounded-lg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                onClick={() => openImage(mediaId)}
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
              key={selected}
              result={results.get(selected)}
              onRetry={() => reload(selected)}
              alt={resolvedTitle}
              enlarged
            />}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
