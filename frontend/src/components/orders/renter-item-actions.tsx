"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  AlertTriangle,
  ArrowDownLeft,
  CheckCircle2,
  PackageCheck,
  RotateCcw,
  XCircle,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MediaThumbnailList } from "@/components/media/media-thumbnail-list";
import { getIntlLocale } from "@/i18n/locales";
import type { RenterUnit, ReturnRequestResponse } from "@/types/rental-returns";
import { UnitHandoverEvidence } from "./unit-handover-evidence";
import { cn } from "@/utils/cn";
import { formatReturnDecision, formatReturnRequestStatus } from "@/utils/rental-returns";
import { RenterReviewAction } from "@/components/reviews/renter-review-action";
import { AcknowledgeReceiptDialog } from "./acknowledge-receipt-dialog";
import { CancelNotDeliveredDialog } from "./cancel-not-delivered-dialog";
import { ItemDeductionCard } from "./item-deduction-card";
import { ReturnRequestDialog } from "./return-request-dialog";

type SettlementInfo = {
  returnsCompletedAt: string | null;
  deductionDeadline: string | null;
  deductionStatus: string | null;
  proposedDeductionAmount: number | null;
  renterResponseDeadline: string | null;
  finalDeductionAmount: number | null;
  depositRefundAmount: number | null;
  settledAt: string | null;
};

type RenterItemActionsProps = {
  orderId?: string;
  itemId: string;
  itemName: string;
  itemStatus: string;
  startDate?: string | null;
  reviewStatus?: unknown;
  handover?: {
    actualHandoverAt?: string | null;
    renterAcknowledgedAt?: string | null;
    mediaIds?: string[] | null;
    units?: Array<{
      assignmentId: string;
      mediaIds?: string[] | null;
      condition?: string | null;
      note?: string | null;
    }> | null;
  } | null;
  units?: RenterUnit[] | null;
  returnRequests?: ReturnRequestResponse[] | null;
  settlement?: SettlementInfo | null;
  currency?: string | null;
};

function formatDate(value: string | null | undefined, intlLocale: string, withTime = false) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(intlLocale, {
    dateStyle: "short",
    ...(withTime ? { timeStyle: "short" as const } : {}),
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

function canCancelNotDelivered(startDate?: string | null, status?: string | null): boolean {
  if (status !== "AWAITING_HANDOVER" || !startDate) return false;
  const parts = startDate.slice(0, 10).split("-").map(Number);
  if (parts.length < 3 || !parts[0] || !parts[1] || !parts[2]) return false;
  // D is startDate. From 00:00 VN time on D+1 (UTC+7 -> -7 hours UTC)
  const dPlus1VN = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + 1, -7, 0, 0));
  return Date.now() >= dPlus1VN.getTime();
}

export function RenterItemActions({
  orderId,
  itemId,
  itemName,
  itemStatus,
  startDate,
  reviewStatus,
  handover,
  units,
  returnRequests,
  settlement,
  currency = "VND",
}: RenterItemActionsProps) {
  const t = useTranslations("orders");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const [isAckDialogOpen, setIsAckDialogOpen] = useState(false);
  const [isCancelNotDeliveredOpen, setIsCancelNotDeliveredOpen] = useState(false);
  const [isReturnDialogOpen, setIsReturnDialogOpen] = useState(false);

  // Condition 1: Can acknowledge receipt if Supplier handed over and Renter has not acknowledged yet
  const canAcknowledge = Boolean(handover?.actualHandoverAt && !handover?.renterAcknowledgedAt);

  // Condition 2: Can cancel not delivered if AWAITING_HANDOVER and past D+1 VN time
  const canCancel = canCancelNotDelivered(startDate, itemStatus);

  // Condition 3: Can declare return ONLY AFTER Renter has acknowledged receipt of machines
  const hasAcknowledgedReceipt = Boolean(handover?.renterAcknowledgedAt);
  const availableUnits = units ?? [];
  const canDeclareReturn =
    hasAcknowledgedReceipt &&
    itemStatus === "IN_RENTAL" &&
    availableUnits.some(
      (u) =>
        u.canRequestReturn !== false &&
        !u.hasOpenReturnRequest &&
        u.status !== "RELEASED" &&
        !u.status.startsWith("RETURNED"),
    );
  const requests = returnRequests ?? [];

  return (
    <div className="mt-3 space-y-3">
      {/* Primary Actions Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Acknowledge Receipt Button */}
        {canAcknowledge && (
          <Button
            className="bg-emerald-600 text-white hover:bg-emerald-700"
            onClick={() => setIsAckDialogOpen(true)}
            size="sm"
            type="button"
          >
            <PackageCheck className="mr-1.5 size-4" />
            {t("itemActions.acknowledgeReceipt")}
          </Button>
        )}

        {/* Cancel Not Delivered Button */}
        {canCancel && (
          <Button
            className="border-rose-300 text-rose-700 hover:bg-rose-50"
            onClick={() => setIsCancelNotDeliveredOpen(true)}
            size="sm"
            type="button"
            variant="secondary"
          >
            <XCircle className="mr-1.5 size-4 text-rose-600" />
            {t("itemActions.cancelNotDelivered")}
          </Button>
        )}

        {/* Declare Return Button */}
        {canDeclareReturn && (
          <Button
            className="border-primary text-primary hover:bg-hover-accent"
            onClick={() => setIsReturnDialogOpen(true)}
            size="sm"
            type="button"
            variant="secondary"
          >
            <ArrowDownLeft className="mr-1.5 size-4" />
            {t("itemActions.declareReturn")}
          </Button>
        )}

        {/* Review Action Button */}
        {orderId && (
          <RenterReviewAction
            itemId={itemId}
            itemName={itemName}
            itemStatus={itemStatus}
            orderId={orderId}
            reviewStatus={reviewStatus}
          />
        )}
      </div>

      {handover?.actualHandoverAt && availableUnits.length > 0 && (
        <details className="border-t border-border pt-3 text-xs">
          <summary className="cursor-pointer font-semibold">{t("itemActions.handoverEvidenceSummary")}</summary>
          <div className="mt-3"><UnitHandoverEvidence itemId={itemId} units={availableUnits} /></div>
        </details>
      )}

      {/* Return Requests History List */}
      {requests.length > 0 && (
        <div className="space-y-4 border-t border-border pt-4 text-xs">
          <h4 className="flex items-center gap-1.5 font-semibold text-foreground">
            <RotateCcw className="size-3.5 text-primary" />
            {t("itemActions.returnRequestsTitle", { count: requests.length })}
          </h4>

          <div className="space-y-3">
            {requests.map((request, requestIndex) => {
              const statusInfo = formatReturnRequestStatus(request.status);
              const hasMixedStatuses = new Set(request.units?.map((unit) => formatReturnRequestStatus(unit.status).label)).size > 1;

              return (
                <article
                  aria-label={t("itemActions.returnRequestAria", { index: requestIndex + 1 })}
                  className="space-y-3 rounded-lg border border-border p-4"
                  key={request.returnRequestId}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">
                      {t("itemActions.returnBatchTitle", { index: requestIndex + 1 })}
                      <span className="ml-2 font-normal text-muted-foreground">{t("itemActions.unitCount", { count: request.units?.length ?? 0 })}</span>
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge className="px-2 py-0.5 text-[11px]" variant={statusInfo.variant}>{statusInfo.label}</Badge>
                      {request.isOverdue && (
                        <Badge variant="destructive">
                          <AlertTriangle className="mr-1 size-3" /> {t("itemActions.overdue24h")}
                        </Badge>
                      )}
                    </div>
                  </div>

                  <dl className="flex flex-wrap gap-x-5 gap-y-1.5 text-[11px] leading-5">
                    <div className="flex flex-wrap gap-x-1">
                      <dt className="text-muted-foreground">{t("itemActions.returnedAt")}</dt>
                      <dd className="font-medium">{formatDate(request.actualReturnAt, intlLocale, true)}</dd>
                    </div>
                    <div className="flex flex-wrap gap-x-1">
                      <dt className="text-muted-foreground">{t("itemActions.submittedAt")}</dt>
                      <dd className="font-medium">{formatDate(request.submittedAt, intlLocale, true)}</dd>
                    </div>
                    {request.confirmationDeadlineAt && (
                      <div className="flex flex-wrap gap-x-1">
                        <dt className="text-muted-foreground">{t("itemActions.confirmationDeadline")}</dt>
                        <dd className="font-medium">{formatDate(request.confirmationDeadlineAt, intlLocale, true)}</dd>
                      </div>
                    )}
                  </dl>

                  {request.note && (
                    <p className="whitespace-pre-wrap text-xs leading-5 text-muted-foreground">
                      <span className="font-medium text-foreground">{t("itemActions.notePrefix")}</span>{request.note}
                    </p>
                  )}

                  {request.units && request.units.length > 0 && (
                    <div className={cn("grid gap-3", request.units.length > 1 && "sm:grid-cols-2")}>
                      {request.units.map((unit, unitIndex) => {
                        const unitStatus = formatReturnRequestStatus(unit.status);
                        const originalIndex = availableUnits.findIndex((available) => available.assignmentId === unit.rentalUnitAssignmentId);
                        const unitNumber = originalIndex >= 0 ? originalIndex + 1 : unitIndex + 1;
                        return (
                          <div
                            className="min-w-0 space-y-2 rounded-md border border-border p-3"
                            key={unit.rentalUnitAssignmentId}
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold">
                                {t("itemActions.unitLabel", { index: unitNumber })}{" "}
                                <span className="font-mono text-muted-foreground">({unit.rentalUnitAssignmentId.slice(-8)})</span>
                              </p>
                              {(hasMixedStatuses || unitStatus.label !== statusInfo.label) && (
                                <Badge className="px-2 py-0.5 text-[10px]" variant={unitStatus.variant}>{unitStatus.label}</Badge>
                              )}
                            </div>
                            {unit.closedAt && (
                              <p className="text-[11px] text-muted-foreground">{t("itemActions.confirmedAt", { date: formatDate(unit.closedAt, intlLocale, true) })}</p>
                            )}
                            {unit.mediaIds && unit.mediaIds.length > 0 && (
                              <MediaThumbnailList
                                itemId={itemId}
                                mediaIds={unit.mediaIds}
                                size="sm"
                                title={t("itemActions.returnPhotosTitle")}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Issues */}
                  {request.issues && request.issues.length > 0 && (
                    <div className="space-y-2 border-t border-border pt-3">
                      {request.issues.map((issue) => (
                        <div
                          className="space-y-2 rounded-md bg-rose-50/70 p-3 text-xs text-rose-950"
                          key={issue.issueId}
                        >
                          <p className="font-semibold">{t("itemActions.issuePrefix", { reason: issue.reason })}</p>
                          {issue.note && <p className="italic text-muted-foreground">&quot;{issue.note}&quot;</p>}
                          {issue.mediaIds && issue.mediaIds.length > 0 && (
                            <MediaThumbnailList
                              itemId={itemId}
                              mediaIds={issue.mediaIds}
                              size="sm"
                              title={t("itemActions.issuePhotosTitle")}
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Resolutions */}
                  {request.resolutions && request.resolutions.length > 0 && (
                    <div className="space-y-3 rounded-md bg-blue-50/50 p-3 text-xs">
                      <span className="font-semibold text-blue-950 flex items-center gap-1">
                        <CheckCircle2 className="size-3 text-blue-600" />
                        {t("itemActions.adminResolutionTitle")}
                      </span>
                      {request.resolutions.map((res) => (
                        <div className="space-y-2 text-blue-900" key={res.resolutionId}>
                          <p className="font-semibold">{formatReturnDecision(res.decision)}</p>
                          {res.decisionNote && (
                            <p className="italic text-muted-foreground">&quot;{res.decisionNote}&quot;</p>
                          )}
                          <p className="text-[10px] text-blue-800">
                            {t("itemActions.resolvedAt", { date: formatDate(res.resolvedAt, intlLocale, true) })}
                          </p>
                          {res.resolutionMediaIds && res.resolutionMediaIds.length > 0 && (
                            <MediaThumbnailList
                              itemId={itemId}
                              mediaIds={res.resolutionMediaIds}
                              size="sm"
                              title={t("itemActions.resolutionPhotosTitle")}
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Deduction proposal & response card */}
      <ItemDeductionCard currency={currency} itemId={itemId} settlement={settlement} />

      {/* Dialog instances */}
      <AcknowledgeReceiptDialog
        itemId={itemId}
        itemName={itemName}
        units={availableUnits}
        onOpenChange={setIsAckDialogOpen}
        open={isAckDialogOpen}
      />

      <CancelNotDeliveredDialog
        itemId={itemId}
        itemName={itemName}
        onOpenChange={setIsCancelNotDeliveredOpen}
        open={isCancelNotDeliveredOpen}
      />

      {isReturnDialogOpen && <ReturnRequestDialog
        itemId={itemId}
        itemName={itemName}
        onOpenChange={setIsReturnDialogOpen}
        open={isReturnDialogOpen}
        units={availableUnits}
      />}

    </div>
  );
}
