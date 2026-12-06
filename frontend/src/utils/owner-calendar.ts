import type { OwnerCalendarQuery } from "../lib/validations/owner-calendar.ts";
import { getTodayDate } from "./calendar.ts";

export function calendarSixMonthsAfter(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + 6, 1));
  const last = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return target.toISOString().slice(0, 10);
}

export function initialOwnerCalendarQuery(
  today = getTodayDate(),
  listingId?: string,
): OwnerCalendarQuery {
  const start = new Date(`${today}T12:00:00Z`);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  return {
    from: start.toISOString().slice(0, 10),
    to: end.toISOString().slice(0, 10),
    snapshotDate: today,
    page: 1,
    pageSize: 20,
    ...(listingId ? { listingId } : {}),
  };
}

export type CalendarChange = {
  eventId: string;
  listingId: string;
  assetIds: string[];
  from: string | null;
  to: string | null;
};
export function calendarChangeAffectsQuery(
  event: CalendarChange,
  query: OwnerCalendarQuery,
  today: string,
) {
  const intersects = (from: string, to: string) =>
    (event.from === null || event.from <= to) &&
    (event.to === null || event.to >= from);
  // KPI and upcoming have owner-wide scopes, even when the timeline is filtered.
  return (
    intersects(query.snapshotDate, query.snapshotDate) ||
    intersects(today, calendarSixMonthsAfter(today)) ||
    ((!query.listingId || query.listingId === event.listingId) &&
      intersects(query.from, query.to))
  );
}
