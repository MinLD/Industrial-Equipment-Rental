"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { RentalEvidenceGallery } from "@/components/media/rental-evidence-gallery";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getIntlLocale } from "@/i18n/locales";
import { getSupplierUnitEvidence } from "@/services/rental-evidence-service";
import { normalizeEnumKey } from "@/utils/rental-returns";

type Props = { subOrderId: string; itemId: string; assignmentId: string; defaultOpen?: boolean; returnRequestId?: string };

const UNIT_CONDITION_KEYS = {
  NORMAL: "orders.detailDrawer.unitCondition.NORMAL",
  DAMAGED: "orders.detailDrawer.unitCondition.DAMAGED",
} as const;

const RETURN_REQUEST_STATUS_KEYS = {
  PENDINGSUPPLIERCONFIRMATION: "orders.detailDrawer.returnRequestStatus.PENDINGSUPPLIERCONFIRMATION",
  DISPUTED: "orders.detailDrawer.returnRequestStatus.DISPUTED",
  CONFIRMED: "orders.detailDrawer.returnRequestStatus.CONFIRMED",
  REJECTED: "orders.detailDrawer.returnRequestStatus.REJECTED",
  RESOLVED: "orders.detailDrawer.returnRequestStatus.RESOLVED",
} as const;

export function SupplierUnitEvidence(props: Props) {
  const t = useTranslations("own");
  const [open, setOpen] = useState(Boolean(props.defaultOpen));
  const [openedOnce, setOpenedOnce] = useState(Boolean(props.defaultOpen));
  return (
    <details open={open} onToggle={(event) => {
      setOpen(event.currentTarget.open);
      if (event.currentTarget.open) setOpenedOnce(true);
    }} className="w-full rounded-md bg-muted/20 p-3 text-sm leading-6">
      <summary className="cursor-pointer font-semibold">
        {t("orders.unitEvidence.summary", { id: props.assignmentId.slice(-8) })}
      </summary>
      {openedOnce && <UnitComparison key={`${props.subOrderId}:${props.itemId}:${props.assignmentId}:${props.returnRequestId ?? "all"}`} {...props} active={open} />}
    </details>
  );
}

function UnitComparison({ subOrderId, itemId, assignmentId, returnRequestId, active }: Props & { active: boolean }) {
  const t = useTranslations("own");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const [detail, setDetail] = useState<Awaited<ReturnType<typeof getSupplierUnitEvidence>> | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const formatCondition = (condition?: string | null) => {
    const key = UNIT_CONDITION_KEYS[normalizeEnumKey(condition) as keyof typeof UNIT_CONDITION_KEYS];
    return key ? t(key) : (condition || "—");
  };

  const formatStatusLabel = (status?: string | null) => {
    const key = RETURN_REQUEST_STATUS_KEYS[normalizeEnumKey(status) as keyof typeof RETURN_REQUEST_STATUS_KEYS];
    return key ? t(key) : (status || "—");
  };

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    void getSupplierUnitEvidence(subOrderId, itemId, assignmentId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setDetail(data);
          setFailed(false);
        }
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [subOrderId, itemId, assignmentId, attempt, active]);

  if (failed) return (
    <div className="mt-3 space-y-2" role="alert">
      <p>{t("orders.unitEvidence.loadError")}</p>
      <Button type="button" size="sm" variant="secondary" onClick={() => { setFailed(false); setAttempt((value) => value + 1); }}>
        {t("common.retry")}
      </Button>
    </div>
  );
  if (!detail) return (
    <div role="status" aria-label={t("orders.unitEvidence.loadingAria")} className="mt-3 grid gap-4 sm:grid-cols-2">
      {[0, 1].map((column) => (
        <div className="space-y-3 rounded-lg bg-muted/20 p-2" key={column}>
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-3 w-20" />
          <Skeleton className="size-24" />
        </div>
      ))}
    </div>
  );

  const returnEvidence = detail.renterReturnEvidence?.filter((evidence) =>
    !returnRequestId || evidence.returnRequestId === returnRequestId,
  ) ?? [];

  return (
    <div className="mt-3 grid gap-4 sm:grid-cols-2">
      <section className="space-y-2 rounded-lg bg-muted/20 p-2">
        <h5 className="font-semibold">{t("orders.unitEvidence.beforeRental")}</h5>
        {detail.unit.handoverCondition && <p>{formatCondition(detail.unit.handoverCondition)}</p>}
        {detail.unit.handoverNote && <p className="whitespace-pre-wrap">{detail.unit.handoverNote}</p>}
        <RentalEvidenceGallery itemId={itemId} mediaIds={detail.unit.handoverMediaIds} title={t("orders.unitEvidence.handoverPhotosTitle")} />
      </section>
      <section className="space-y-3 rounded-lg bg-muted/20 p-2">
        <h5 className="font-semibold">{t("orders.unitEvidence.onReturn")}</h5>
        {!returnEvidence.length && <p className="text-muted-foreground">{t("orders.unitEvidence.noRenterPhotos")}</p>}
        {returnEvidence.map((evidence) => (
          <div className="space-y-2 border-b border-border pb-2" key={evidence.returnRequestId}>
            {/* The surrounding request card already displays its time, status and note. */}
            {!returnRequestId && (
              <>
                <p>{new Date(evidence.actualReturnAt).toLocaleString(intlLocale, { timeZone: "Asia/Ho_Chi_Minh" })} · {formatStatusLabel(evidence.status)}</p>
                {evidence.note && <p className="whitespace-pre-wrap">{evidence.note}</p>}
              </>
            )}
            <RentalEvidenceGallery itemId={itemId} mediaIds={evidence.mediaIds} title={t("orders.unitEvidence.renterReturnPhotosTitle")} />
          </div>
        ))}
        {Boolean(detail.unit.returnCondition || detail.unit.returnMediaIds?.length) && (
          <div className="space-y-2">
            <p className="font-semibold">{t("orders.unitEvidence.supplierInspectionTitle")}</p>
            {detail.unit.returnCondition && <p>{formatCondition(detail.unit.returnCondition)}</p>}
            {detail.unit.returnNote && <p className="whitespace-pre-wrap">{detail.unit.returnNote}</p>}
            <RentalEvidenceGallery itemId={itemId} mediaIds={detail.unit.returnMediaIds} title={t("orders.unitEvidence.supplierReturnPhotosTitle")} />
          </div>
        )}
      </section>
    </div>
  );
}
