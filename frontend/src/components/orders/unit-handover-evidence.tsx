"use client";

import { useTranslations } from "next-intl";

import { RentalEvidenceGallery } from "@/components/media/rental-evidence-gallery";
import type { RenterUnit } from "@/types/rental-returns";
import { formatUnitCondition } from "@/utils/rental-returns";
import { cn } from "@/utils/cn";

export function UnitHandoverEvidence({ itemId, units, showLabel = true }: { itemId: string; units: RenterUnit[]; showLabel?: boolean }) {
  const t = useTranslations("orders");
  return (
    <div className={cn("grid gap-4", units.length > 1 && "sm:grid-cols-2")}>
      {units.map((unit, index) => (
        <div className={cn("min-w-0 space-y-2 text-xs", showLabel && "rounded-md border border-border p-3")} key={unit.assignmentId}>
          {showLabel && <p className="font-semibold">{t("handoverEvidence.unitLabel", { index: index + 1 })} <span className="font-mono text-muted-foreground">({unit.assignmentId.slice(-8)})</span></p>}
          {unit.handoverCondition && <p>{t("handoverEvidence.conditionLabel", { condition: formatUnitCondition(unit.handoverCondition) })}</p>}
          {unit.handoverNote && <p className="whitespace-pre-wrap text-muted-foreground">{unit.handoverNote}</p>}
          <RentalEvidenceGallery itemId={itemId} mediaIds={unit.handoverMediaIds} title={t("handoverEvidence.photosTitle")} />
        </div>
      ))}
    </div>
  );
}
