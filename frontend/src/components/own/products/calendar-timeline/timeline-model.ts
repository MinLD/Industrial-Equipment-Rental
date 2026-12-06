import type {
  CalendarBlockReason,
  CreateInventoryCalendarBlockRequest,
} from "@/types/inventory";
import type {
  OwnerCalendarEntry,
  OwnerCalendarOrder,
  OwnerCalendarResponse,
} from "@/lib/validations/owner-calendar";

export type TimelineStatus = "available" | "rented" | "blocked" | "unavailable";
export type TimelineAsset = {
  id: string;
  code: string;
  serial: string | null;
  acceptingBookings: boolean;
  suspensionReason: string | null;
  listingActive: boolean;
};
export type TimelineEquipment = {
  id: string;
  name: string;
  model: string;
  icon: "equipment";
  thumbnailUrl: string | null;
  totalCount: number;
  matchedCount: number;
  pageComplete: boolean;
  assets: TimelineAsset[];
};
type TimelineEventBase = {
  id: string;
  assetId: string;
  from: string;
  to: string | null;
  reference: string;
  note?: string;
  order?: OwnerCalendarOrder | null;
};
export type TimelineRentalEvent = TimelineEventBase & { kind: "rented" };
export type TimelineBlockEvent = TimelineEventBase & {
  kind: "blocked";
  to: string;
  reason: CalendarBlockReason;
  version: number;
  updatedAt?: string | null;
};
export type TimelineHeldEvent = TimelineEventBase & {
  kind: "unavailable";
  holdExpiresAt: string | null;
};
export type TimelineEvent =
  TimelineRentalEvent | TimelineBlockEvent | TimelineHeldEvent;
export type TimelineBlockDraft = CreateInventoryCalendarBlockRequest & {
  assetId: string;
};
export type TimelineContext = {
  equipment: TimelineEquipment;
  asset: TimelineAsset;
  event: TimelineEvent;
};

export function mapCalendarEntry(entry: OwnerCalendarEntry): TimelineEvent {
  const base = {
    id: entry.id,
    assetId: entry.assetId,
    from: entry.startDate,
    to: entry.endDate,
    reference: entry.order?.subOrderCode ?? "",
    note: entry.note ?? undefined,
    order: entry.order,
  };
  if (entry.type === "CalendarBlock") {
    if (!entry.reason || entry.version == null || entry.endDate == null)
      throw new Error("Incomplete calendar block.");
    return {
      ...base,
      kind: "blocked",
      to: entry.endDate,
      reason: entry.reason,
      version: entry.version,
      updatedAt: entry.updatedAt,
    };
  }
  if (entry.type === "Held")
    return {
      ...base,
      kind: "unavailable",
      holdExpiresAt: entry.holdExpiresAt ?? null,
    };
  return { ...base, kind: "rented" };
}

export function mapOwnerCalendar(data?: Pick<OwnerCalendarResponse, "groups">) {
  const equipmentGroups: TimelineEquipment[] = (data?.groups ?? []).map(
    ({ listing, assets, thumbnailUrl }) => ({
      id: listing.listingId,
      name: listing.name,
      model: listing.model,
      icon: "equipment",
      thumbnailUrl,
      totalCount: listing.totalAssetCount,
      matchedCount: listing.matchedAssetCount,
      pageComplete: listing.pageAssetCount === listing.matchedAssetCount,
      assets: assets.map(({ asset }) => ({
        id: asset.assetId,
        code: asset.assetCode,
        serial: asset.serialNumber?.trim() || null,
        acceptingBookings: asset.acceptingBookings,
        suspensionReason: asset.suspensionReason,
        listingActive:
          listing.status === 2 ||
          String(listing.status).toLowerCase() === "active",
      })),
    }),
  );
  return {
    equipmentGroups,
    events: (data?.groups ?? []).flatMap((group) =>
      group.assets.flatMap((asset) => asset.entries.map(mapCalendarEntry)),
    ),
  };
}

export function getAssetTimelineStatus(
  asset: TimelineAsset,
  date: string,
  events: TimelineEvent[],
): TimelineStatus {
  const matches = events.filter(
    (entry) =>
      entry.assetId === asset.id &&
      entry.from <= date &&
      (entry.to === null || entry.to >= date),
  );
  if (matches.some((entry) => entry.kind === "rented")) return "rented";
  if (matches.some((entry) => entry.kind === "blocked")) return "blocked";
  if (!asset.acceptingBookings || !asset.listingActive || matches.length)
    return "unavailable";
  return "available";
}

export function findTimelineAsset(
  assetId: string,
  equipmentGroups: TimelineEquipment[],
) {
  for (const equipment of equipmentGroups) {
    const asset = equipment.assets.find((item) => item.id === assetId);
    if (asset) return { equipment, asset };
  }
  return null;
}

export function getTimelineAssetLabel(
  asset: Pick<TimelineAsset, "serial">,
  unavailable: string,
) {
  return asset.serial?.trim() || unavailable;
}
