"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCalendarBlockReasonLabel } from "@/config/inventory";
import { getOwnerCalendarOrderAction } from "@/services/actions/owner-calendar-actions";
import { EquipmentThumbnail } from "./equipment-thumbnail";
import { formatTimelineDate } from "./timeline-dates";
import { getTimelineAssetLabel, type TimelineContext } from "./timeline-model";

export function TimelineEventDetails({
  context,
}: {
  context: TimelineContext;
}) {
  const t = useTranslations("own.products.timeline");
  const tStatus = useTranslations("own.orders.statuses");
  const locale = useLocale();
  const { event, equipment, asset } = context;
  const assetLabel = getTimelineAssetLabel(asset, t("serialUnavailable"));
  const orderId = event.order?.subOrderId;
  const detail = useQuery({
    queryKey: ["owner-calendar-order", orderId],
    queryFn: () => getOwnerCalendarOrderAction(orderId!),
    enabled: Boolean(orderId),
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const order = detail.data?.success ? detail.data.data : null;
  const rawStatus = order?.status ?? event.order?.itemStatus;
  const statusKey = String(rawStatus ?? "")
    .replace(/[^A-Za-z]/g, "")
    .toUpperCase();
  const rows: Array<[string, string]> = [
    [t("equipment"), `${equipment.name} ${equipment.model}`.trim()],
    [t("serial"), assetLabel],
    [t("scheduleType"), t(`status.${event.kind}`)],
    [
      t("period"),
      `${formatTimelineDate(event.from, locale, { day: "2-digit", month: "2-digit", year: "numeric" })} – ${event.to ? formatTimelineDate(event.to, locale, { day: "2-digit", month: "2-digit", year: "numeric" }) : t("openEnded")}`,
    ],
  ];
  if (event.kind === "blocked")
    rows.push([
      t("blockReason"),
      getCalendarBlockReasonLabel(event.reason, locale),
    ]);
  if (event.order) rows.push([t("reference"), event.order.subOrderCode]);
  if (rawStatus != null)
    rows.push([
      t("orderStatus"),
      tStatus.has(statusKey) ? tStatus(statusKey) : String(rawStatus),
    ]);
  if (order)
    rows.push(
      [t("customer"), order.renterName || "—"],
      [t("recipient"), order.delivery?.recipientName || "—"],
      [t("deliveryAddress"), order.delivery?.address || "—"],
    );
  if (order?.delivery?.note)
    rows.push([t("deliveryNote"), order.delivery.note]);
  if (event.note) rows.push([t("note"), event.note]);
  if (event.kind === "unavailable" && event.holdExpiresAt) {
    const value = new Date(event.holdExpiresAt);
    rows.push([
      t("holdExpiry"),
      Number.isNaN(value.getTime())
        ? "—"
        : new Intl.DateTimeFormat(locale, {
            dateStyle: "short",
            timeStyle: "short",
            timeZone: "Asia/Ho_Chi_Minh",
          }).format(value),
    ]);
  }
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <EquipmentThumbnail
          src={equipment.thumbnailUrl}
          name={equipment.name}
        />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold" title={assetLabel}>
            {assetLabel}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            {t(`status.${event.kind}`)}
          </p>
        </div>
      </div>
      {event.kind === "rented" ? (
        <p className="text-sm leading-6 text-slate-500">
          {t("rentalReadOnly")}
        </p>
      ) : null}
      {event.kind !== "blocked" && !event.order ? (
        <p className="text-sm text-muted-foreground">
          {t("orderMetadataMissing")}
        </p>
      ) : null}
      {detail.isFetching ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t("loadingOrder")}
        </p>
      ) : null}
      {(detail.data && !detail.data.success) || detail.isError ? (
        <div role="alert" className="space-y-2">
          <p className="text-sm text-error">
            {detail.data && !detail.data.success
              ? detail.data.error.message
              : t("loadError")}
          </p>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void detail.refetch()}
          >
            <RefreshCw className="size-4" />
            {t("reload")}
          </Button>
        </div>
      ) : null}
      <dl className="divide-y divide-slate-100">
        {rows.map(([label, value]) => (
          <div
            className="grid gap-1 py-3 text-sm sm:grid-cols-[140px_minmax(0,1fr)] sm:gap-4"
            key={label}
          >
            <dt className="text-slate-500">{label}</dt>
            <dd className="min-w-0 break-words font-medium sm:text-right">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
