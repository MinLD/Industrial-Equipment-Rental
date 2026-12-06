import test from "node:test";
import assert from "node:assert/strict";
import { ownerCalendarResponseSchema, ownerCalendarEntrySchema, updateOwnerCalendarBlockSchema } from "../src/lib/validations/owner-calendar.ts";
import { calendarSixMonthsAfter, initialOwnerCalendarQuery, calendarChangeAffectsQuery } from "../src/utils/owner-calendar.ts";
import { mapOwnerCalendar, getAssetTimelineStatus, getTimelineAssetLabel } from "../src/components/own/products/calendar-timeline/timeline-model.ts";
import { buildOwnerCalendarResponse } from "../e2e/fixtures/owner-calendar.mjs";

const uid = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const product = { id: uid(6), name: "Máy thật", model: "M1", totalQuantity: 25, status: 2, equipmentTypeId: uid(3), thumbnailUrl: null, categoryIds: [uid(4)] };
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
const url = new URL("https://fixture.local/api/v1/inventory/owner-calendar");
for (const [key, value] of Object.entries(initialOwnerCalendarQuery(today))) url.searchParams.set(key, String(value));
const fixture = (settings = {}) => buildOwnerCalendarResponse(url, settings, product);

test("calendar contract retains all matched groups and global counts across asset pages", () => {
  const data = ownerCalendarResponseSchema.parse(fixture());
  assert.equal(data.totalCount, 28);
  assert.equal(data.statistics.total, 28);
  assert.equal(data.days.length, 7);
  assert.equal(data.groups[0].assets.length, 20);
  assert.equal(data.groups[1].assets.length, 0);
  const model = mapOwnerCalendar(data);
  assert.equal(model.equipmentGroups[0].pageComplete, false);
  assert.equal(model.equipmentGroups[1].matchedCount, 3);
  assert.equal(model.equipmentGroups[1].pageComplete, false);
});

test("calendar rejects invalid totals, page associations and block metadata", () => {
  const badCounts = fixture(); badCounts.statistics.available++;
  assert.equal(ownerCalendarResponseSchema.safeParse(badCounts).success, false);
  const badAsset = fixture(); badAsset.groups[0].assets[0].entries[0].assetId = uid(999);
  assert.equal(ownerCalendarResponseSchema.safeParse(badAsset).success, false);
  const badBlock = { id: uid(600), assetId: uid(80), type: "CalendarBlock", startDate: today, endDate: today, reason: "Maintenance" };
  assert.equal(ownerCalendarEntrySchema.safeParse(badBlock).success, false);
  assert.equal(ownerCalendarEntrySchema.safeParse({ ...badBlock, version: 0 }).success, true);
});

test("calendar preserves overdue occupancy without Rental metadata and distinguishes holds and suspended machines", () => {
  const { equipmentGroups, events } = mapOwnerCalendar(ownerCalendarResponseSchema.parse(fixture({ openEndedRental: true, metadataIncomplete: true })));
  const assets = equipmentGroups[0].assets;
  const rental = events.find((event) => event.assetId === assets[0].id && event.kind === "rented");
  assert.equal(rental.to, null);
  assert.equal(rental.order, null);
  assert.equal(getAssetTimelineStatus(assets[0], "2099-01-01", events), "rented");
  assert.equal(getAssetTimelineStatus(assets[1], today, events), "unavailable");
  assert.equal(getAssetTimelineStatus(assets[2], today, events), "blocked");
  assert.equal(getAssetTimelineStatus(assets[3], today, events), "unavailable");
  assert.equal(getAssetTimelineStatus(assets[4], today, events), "available");
  const overlapping = [...events, { ...rental, id: uid(888), assetId: assets[2].id }];
  assert.equal(getAssetTimelineStatus(assets[2], today, overlapping), "rented");
});

test("calendar six month boundary matches clamped business dates including leap years", () => {
  assert.equal(calendarSixMonthsAfter("2026-08-31"), "2027-02-28");
  assert.equal(calendarSixMonthsAfter("2023-08-31"), "2024-02-29");
  assert.deepEqual(initialOwnerCalendarQuery("2026-12-06"), { from: "2026-11-30", to: "2026-12-06", snapshotDate: "2026-12-06", page: 1, pageSize: 20 });
});

test("calendar invalidation includes open bounds and owner-wide KPI/upcoming despite listing filters", () => {
  const query = { ...initialOwnerCalendarQuery("2026-12-03", uid(6)), from: "2025-01-01", to: "2025-01-07" };
  const event = { eventId: uid(1), listingId: uid(99), assetIds: [], from: "2026-12-03", to: "2026-12-03" };
  assert.equal(calendarChangeAffectsQuery(event, query, "2026-12-03"), true);
  assert.equal(calendarChangeAffectsQuery({ ...event, from: "2027-06-03", to: "2027-06-03" }, query, "2026-12-03"), true);
  assert.equal(calendarChangeAffectsQuery({ ...event, from: "2027-06-04", to: "2027-06-04" }, query, "2026-12-03"), false);
  assert.equal(calendarChangeAffectsQuery({ ...event, from: null, to: null }, query, "2026-12-03"), true);
  assert.equal(calendarChangeAffectsQuery({ ...event, from: "2025-01-07", to: "2025-01-10", listingId: uid(6) }, query, "2026-12-03"), true);
  assert.equal(calendarChangeAffectsQuery({ ...event, from: "2025-01-07", to: "2025-01-10" }, query, "2026-12-03"), false);
});

test("calendar mutations require uint version and at most 500 note characters", () => {
  const update = { startDate: today, endDate: today, reason: "Other", note: "a".repeat(500), expectedVersion: 0 };
  assert.equal(updateOwnerCalendarBlockSchema.safeParse(update).success, true);
  assert.equal(updateOwnerCalendarBlockSchema.safeParse({ ...update, note: "a".repeat(501) }).success, false);
  assert.equal(updateOwnerCalendarBlockSchema.safeParse({ ...update, expectedVersion: undefined }).success, false);
  assert.equal(updateOwnerCalendarBlockSchema.safeParse({ ...update, expectedVersion: -1 }).success, false);
});


test("calendar uses the real serial number without falling back to generated asset codes or database IDs", () => {
  const data = fixture();
  const machine = data.groups[0].assets[0].asset;
  machine.assetCode = "AST-DATABASE-ID";
  machine.serialNumber = "  SERIAL-REAL-001  ";
  let mapped = mapOwnerCalendar(ownerCalendarResponseSchema.parse(data)).equipmentGroups[0].assets[0];
  assert.equal(mapped.id, machine.assetId);
  assert.equal(mapped.serial, "SERIAL-REAL-001");
  assert.equal(getTimelineAssetLabel(mapped, "Unavailable"), "SERIAL-REAL-001");
  for (const serial of [null, "", "   "]) {
    machine.serialNumber = serial;
    mapped = mapOwnerCalendar(ownerCalendarResponseSchema.parse(data)).equipmentGroups[0].assets[0];
    assert.equal(mapped.serial, null);
    assert.equal(mapped.id, machine.assetId);
    assert.equal(getTimelineAssetLabel(mapped, "Unavailable"), "Unavailable");
  }
});
