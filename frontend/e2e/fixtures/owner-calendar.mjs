const uid = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const add = (date, days) => { const value = new Date(`${date}T12:00:00Z`); value.setUTCDate(value.getUTCDate() + days); return value.toISOString().slice(0, 10); };
const todayDate = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const intersects = (entry, from, to) => entry.startDate <= to && (entry.endDate === null || entry.endDate >= from);

export function ownerCalendarFixtureData(profile = {}, product) {
  const today = todayDate();
  const main = { ...product, totalQuantity: profile.productQuantity ?? product.totalQuantity };
  const listings = profile.emptyWarehouse ? [] : [main, ...(profile.productQuantity === undefined ? [{ ...product, id: uid(72), name: "Máy đầm nền phụ", model: "MODEL-SECOND", totalQuantity: 3 }] : [])];
  const machines = listings.flatMap((listing, group) => Array.from({ length: listing.totalQuantity }, (_, index) => ({ listing,
    asset: { assetId: uid(80 + group * 100 + index), listingId: listing.id, assetCode: `${group ? "PHU" : "MAY"}-${String(index + 1).padStart(3, "0")}`, serialNumber: `SERIAL-${group}-${index + 1}`, acceptingBookings: group === 0 && index === 3 ? false : true, suspensionReason: group === 0 && index === 3 ? "Tạm ngừng nhận thuê" : null }, entries: [] })));
  for (const machine of machines) if (Object.hasOwn(profile.serialNumbers ?? {}, machine.asset.assetId)) machine.asset.serialNumber = profile.serialNumbers[machine.asset.assetId];
  const primary = machines.filter((machine) => machine.listing.id === main.id);
  const order = (assetId) => profile.metadataIncomplete ? null : { allocationId: uid(500), assetId, subOrderId: uid(11), subOrderCode: "DH-RESPONSIVE-000000000001-01", rentalItemId: uid(10), assignmentId: uid(8), itemStatus: "IN_RENTAL", subOrderStatus: "IN_RENTAL" };
  if (primary[0]) primary[0].entries.push({ id: uid(500), assetId: primary[0].asset.assetId, type: "Allocated", startDate: add(today, -2), endDate: profile.openEndedRental ? null : add(today, 1), allocationId: uid(500), order: order(primary[0].asset.assetId) });
  if (primary[1]) primary[1].entries.push({ id: uid(501), assetId: primary[1].asset.assetId, type: "Held", startDate: today, endDate: add(today, 2), holdExpiresAt: new Date(Date.now() + 30 * 60000).toISOString(), order: null });
  const initialBlocks = [];
  if (primary[0]) initialBlocks.push({ id: uid(600), assetId: primary[0].asset.assetId, type: "CalendarBlock", startDate: add(today, 3), endDate: add(today, 4), reason: "Inspection", note: "Kiểm định máy", version: 5, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  if (primary[2]) initialBlocks.push({ id: uid(601), assetId: primary[2].asset.assetId, type: "CalendarBlock", startDate: today, endDate: add(today, 2), reason: "Maintenance", note: "Bảo dưỡng máy thật", version: 7, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  if (profile.sharedAllocation && primary[4]) primary[4].entries.push({ ...primary[0].entries[0], assetId: primary[4].asset.assetId, order: order(primary[4].asset.assetId) });
  const blocks = profile.ownerBlocks ?? initialBlocks;
  for (const block of blocks) machines.find((machine) => machine.asset.assetId === block.assetId)?.entries.push(block);
  return { today, machines, blocks };
}
function stateAt(machine, date) {
  const entries = machine.entries.filter((entry) => intersects(entry, date, date));
  if (entries.some((entry) => entry.type === "Allocated")) return "rental";
  if (entries.some((entry) => entry.type === "CalendarBlock")) return "blocked";
  if (!machine.asset.acceptingBookings || entries.some((entry) => entry.type === "Held")) return "unavailable";
  return "available";
}
function counts(machines, date) { const result = { total: machines.length, available: 0, rental: 0, blocked: 0, unavailable: 0 }; for (const machine of machines) result[stateAt(machine, date)]++; return result; }
function upcoming(machines, today, page, pageSize, complete) {
  const items = machines.flatMap((machine) => machine.entries.filter((entry) => entry.type !== "Held" && entry.startDate >= today).map((entry) => ({ id: entry.id, assetId: entry.assetId, listingId: machine.listing.id, listingName: machine.listing.name, assetCode: machine.asset.assetCode, startDate: entry.startDate, endDate: entry.endDate, type: entry.type, order: entry.order ?? null }))).sort((a, b) => a.startDate.localeCompare(b.startDate) || a.id.localeCompare(b.id));
  return { totalCount: items.length, page, pageSize, items: items.slice((page - 1) * pageSize, page * pageSize), orderMetadataComplete: complete };
}
export function buildOwnerCalendarResponse(url, profile, product) {
  const { today, machines } = ownerCalendarFixtureData(profile, product);
  const get = (key) => url.searchParams.get(key);
  const from = get("from") ?? today; const to = get("to") ?? today; const snapshotDate = get("snapshotDate") ?? today;
  const page = Number(get("page") ?? 1); const pageSize = Number(get("pageSize") ?? 20); const query = (get("q") ?? "").toLowerCase();
  const matches = machines.filter((machine) => {
    if (get("listingId") && machine.listing.id !== get("listingId")) return false;
    if (get("categoryId") && !(machine.listing.categoryIds ?? []).includes(get("categoryId"))) return false;
    if (query && !`${machine.listing.name} ${machine.listing.model} ${machine.asset.assetCode} ${machine.asset.serialNumber ?? ""}`.toLowerCase().includes(query)) return false;
    const entries = machine.entries.filter((entry) => intersects(entry, from, to));
    const filter = get("status");
    if (filter === "Available") return machine.asset.acceptingBookings && !entries.length;
    if (filter === "Rental") return entries.some((entry) => entry.type === "Allocated");
    if (filter === "Blocked") return entries.some((entry) => entry.type === "CalendarBlock");
    if (filter === "Unavailable") return !machine.asset.acceptingBookings || entries.some((entry) => entry.type === "Held");
    return true;
  });
  const selected = matches.slice((page - 1) * pageSize, page * pageSize);
  const ids = [...new Set(matches.map((machine) => machine.listing.id))];
  const groups = ids.map((id) => {
    const listing = machines.find((machine) => machine.listing.id === id).listing;
    const pageAssets = selected.filter((machine) => machine.listing.id === id);
    return { listing: { listingId: id, name: listing.name, model: listing.model, equipmentTypeId: listing.equipmentTypeId, thumbnailMediaId: null, status: listing.status, totalAssetCount: machines.filter((machine) => machine.listing.id === id).length, matchedAssetCount: matches.filter((machine) => machine.listing.id === id).length, pageAssetCount: pageAssets.length }, thumbnailUrl: listing.thumbnailUrl, categoryIds: profile.categoryMetadataMissing ? null : listing.categoryIds, assets: pageAssets.map(({ asset, entries }) => ({ asset, entries: entries.filter((entry) => intersects(entry, from, to)) })) };
  });
  const numberOfDays = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  return { from, to, snapshotDate, page, pageSize, totalCount: matches.length, statistics: counts(machines, snapshotDate), days: Array.from({ length: numberOfDays }, (_, index) => ({ date: add(from, index), counts: counts(matches, add(from, index)) })), groups, upcoming: upcoming(machines, today, 1, 3, !profile.metadataIncomplete), orderMetadataComplete: !profile.metadataIncomplete };
}
export async function handleOwnerCalendarFixture(req, url, profile, product, json) {
  const path = url.pathname;
  const state = profile ?? {};
  if (path === "/api/v1/inventory/owner-calendar") {
    (state.ownerCalendarRequests ??= []).push(Object.fromEntries(url.searchParams));
    if (state.calendarApiFailure) { json({ title: "OWNER_CALENDAR_FAILURE", detail: "Không tải được lịch từ Inventory." }, state.calendarApiFailure); return true; }
    if (state.ownerCalendarDelay) await new Promise((resolve) => setTimeout(resolve, state.ownerCalendarDelay));
    const data = buildOwnerCalendarResponse(url, state, product);
    json(state.invalidCalendarResponse ? { ...data, statistics: null } : data); return true;
  }
  if (path === "/api/v1/inventory/owner-calendar/upcoming") {
    const data = ownerCalendarFixtureData(state, product); json(upcoming(data.machines, data.today, Number(url.searchParams.get("page") ?? 1), Number(url.searchParams.get("pageSize") ?? 20), !state.metadataIncomplete)); return true;
  }
  const match = path.match(/^\/api\/v1\/inventory\/assets\/([^/]+)\/calendar-blocks(?:\/([^/]+))?$/);
  if (match) {
    const data = ownerCalendarFixtureData(state, product); state.ownerBlocks ??= data.blocks.map((block) => ({ ...block }));
    const [, assetId, blockId] = match; let text = ""; for await (const chunk of req) text += chunk; const body = text ? JSON.parse(text) : {};
    (state.ownerCalendarWrites ??= []).push({ method: req.method, assetId, blockId, query: Object.fromEntries(url.searchParams), body });
    const target = state.ownerBlocks.find((block) => block.id === blockId && block.assetId === assetId);
    if (req.method !== "POST" && !target) { json({ title: "NOT_FOUND", detail: "Không tìm thấy khoảng chặn." }, 404); return true; }
    const expected = req.method === "DELETE" ? Number(url.searchParams.get("expectedVersion")) : body.expectedVersion;
    if (req.method !== "POST" && (expected !== target.version || state.forceStaleWrite)) {
      if (state.forceStaleWrite) { target.version++; state.forceStaleWrite = false; }
      json({ title: "STALE_INVENTORY_WRITE", detail: "Dữ liệu đã thay đổi. Vui lòng đọc lại trước khi ghi." }, 409); return true;
    }
    const machine = data.machines.find((machine) => machine.asset.assetId === assetId);
    if (req.method !== "DELETE" && machine?.entries.some((entry) => entry.id !== blockId && intersects(entry, body.startDate, body.endDate))) { json({ title: "ASSET_UNAVAILABLE", detail: "Máy đã có lịch trong khoảng ngày này." }, 409); return true; }
    if (req.method === "DELETE") { state.ownerBlocks = state.ownerBlocks.filter((block) => block !== target); json(null, 204); return true; }
    const block = { ...body, id: blockId ?? uid(700 + state.ownerCalendarWrites.length), assetId, type: "CalendarBlock", version: target ? target.version + 1 : 1, createdAt: target?.createdAt ?? new Date().toISOString(), updatedAt: new Date().toISOString() }; delete block.expectedVersion;
    if (target) Object.assign(target, block); else state.ownerBlocks.push(block);
    json(block, req.method === "POST" ? 201 : 200); return true;
  }
  const assetCalendar = path.match(/^\/api\/v1\/inventory\/assets\/([^/]+)\/calendar$/);
  if (assetCalendar && profile) { const data = ownerCalendarFixtureData(state, product); const machine = data.machines.find((machine) => machine.asset.assetId === assetCalendar[1]); if (machine) { json({ assetId: machine.asset.assetId, startDate: data.today, endDate: add(data.today, 180), entries: machine.entries }); return true; } }
  return false;
}
