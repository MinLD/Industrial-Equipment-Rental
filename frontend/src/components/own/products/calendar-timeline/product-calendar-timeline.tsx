"use client";

import type { OwnerCalendarQuery } from "@/lib/validations/owner-calendar";
import { EquipmentTimeline } from "./equipment-timeline";

export function ProductCalendarTimeline({
  initialToday,
  initialParams,
}: {
  initialToday: string;
  initialParams: OwnerCalendarQuery;
}) {
  return (
    <EquipmentTimeline
      key={initialParams.listingId}
      embedded
      initialToday={initialToday}
      initialParams={initialParams}
    />
  );
}
