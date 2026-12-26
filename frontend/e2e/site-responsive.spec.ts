import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { expect, test, type Page, type Locator, type BrowserContext, type WebSocketRoute } from "@playwright/test";
import { LOCALE_COOKIE_NAME } from "../src/i18n/locales";

const fixtureBase = "http://127.0.0.1:3017";
const uuid = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const future = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const pageFiles = readdirSync("src/app", { recursive: true })
  .map(String).filter((file) => file.endsWith("page.tsx") && !file.startsWith("test-"));
const routes = pageFiles.map((file) => {
  let path = `/${file.replace(/\/page\.tsx$/, "").replace(/^\([^)]*\)\/?/, "")}`;
  if (path.includes("[id]")) path = path.replace("[id]", path.includes("products") ? uuid(6) : uuid(12));
  if (path === "/checkout") path += `?listingId=${uuid(6)}&quantity=1&from=${future(7)}&to=${future(12)}`;
  if (path === "/checkout/payment") path += `?operationId=${uuid(44)}`;
  const role = path.startsWith("/admin") ? "adm" : path.startsWith("/own") ? "own" : /^\/(account|cart|checkout|orders|notifications|partner)(\/|\?|$)/.test(path) ? "cus" : "guest";
  return { path, role };
});

test.use({ hasTouch: true, isMobile: true });

async function prepare(page: Page, context: BrowserContext, role: string, state = "data", locale = "vi") {
  const cookies = [
    { name: LOCALE_COOKIE_NAME, value: locale, domain: "127.0.0.1", path: "/" },
    { name: "responsive_state", value: state, domain: "127.0.0.1", path: "/" },
  ];
  if (role !== "guest") {
    const claims = Buffer.from(JSON.stringify({ sub: uuid(1), roles: [role], exp: Math.floor(Date.now() / 1000) + 86400 })).toString("base64url");
    const token = `eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.${claims}.fixture`;
    cookies.push(...["accessToken", "refreshToken"].map((name) => ({ name, value: token, domain: "127.0.0.1", path: "/" })));
  }
  await context.addCookies(cookies);
  await page.route("https://dev-api.lazyops.cloud/**", async (route) => {
    const url = new URL(route.request().url());
    const response = await page.request.fetch(`${fixtureBase}${url.pathname}${url.search}`, {
      method: route.request().method(), data: route.request().postDataBuffer() ?? undefined,
      headers: { cookie: `responsive_state=${state}`, origin: "http://127.0.0.1:3009" },
    });
    await route.fulfill({ response });
  });
  await page.route("**/hubs/**", (route) => route.fulfill({ status: 503, json: { detail: "Realtime disabled in layout fixtures" } }));
}

async function inspectLayout(page: Page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const clipped = [...document.querySelectorAll<HTMLElement>('main input, main select, main button, main h1, main h2, [role="dialog"] input, [role="dialog"] select, [role="dialog"] button')].filter((el) => {
      const bounds = el.getBoundingClientRect();
      if (!bounds.width || !bounds.height || getComputedStyle(el).visibility === "hidden") return false;
      if (el.closest('[aria-hidden="true"], [aria-roledescription="carousel"], [data-state="inactive"]')) return false;
      if (bounds.left >= -1 && bounds.right <= innerWidth + 1) return false;
      for (let parent = el.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(parent).overflowX) && parent.scrollWidth > parent.clientWidth) return false;
      }
      return true;
    }).map((el) => ({ tag: el.tagName, label: el.getAttribute("aria-label") || el.textContent?.slice(0, 80), className: el.className }));
    return { viewport: innerWidth, document: root.scrollWidth, clipped };
  });
}

for (const entry of [
  { path: "/admin/refunds", role: "adm", hasImage: false, blocks: 1 },
  { path: "/admin/payouts", role: "adm", hasImage: false, blocks: 1 },
  { path: "/admin/return-requests", role: "adm", hasImage: false, blocks: 1 },
  { path: "/admin/organizations", role: "adm", hasImage: true, blocks: 1 },
  { path: "/admin/catalog/brands", role: "adm", hasImage: true, blocks: 3 },
  { path: "/own/products", role: "own", hasImage: true, blocks: 2 },
  { path: `/own/products/assets?productId=${uuid(6)}`, role: "own", hasImage: true, blocks: 3 },
]) {
  test(`table typography and loading placeholders follow the displayed columns ${entry.path}`, async ({ page, context }) => {
    await prepare(page, context, entry.role);
    await page.goto(entry.path);
    await page.waitForLoadState("networkidle");
    const table = page.locator('main [data-slot="data-table"] table').first();
    await expect(table.locator('tbody tr').first()).toBeVisible();
    const typography = await table.evaluate((element) => {
      const textElements = [...element.querySelectorAll<HTMLElement>("th, td, span, p, button, a")].filter((node) =>
        [...node.childNodes].some((child) => child.nodeType === Node.TEXT_NODE && child.textContent?.trim()),
      );
      return {
        sizes: [...new Set(textElements.map((node) => getComputedStyle(node).fontSize))],
        families: [...new Set(textElements.map((node) => getComputedStyle(node).fontFamily))],
      };
    });
    expect(typography.sizes).toEqual(["14px"]);
    expect(typography.families).toHaveLength(1);
    const geometry = () => table.locator("tbody tr").first().locator("td").evaluateAll((cells) => cells.map((cell) => {
      const bounds = cell.getBoundingClientRect();
      return { width: Math.round(bounds.width * 10) / 10, height: Math.round(bounds.height * 10) / 10 };
    }));
    const clippedHeaders = () => table.locator("thead th").evaluateAll((cells) => cells.flatMap((cell) => {
      const label = cell.querySelector<HTMLElement>('[data-slot="data-table-header-label"]');
      if (!label) return [];
      const style = getComputedStyle(cell);
      const requiredWidth = label.getBoundingClientRect().width + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      return requiredWidth > cell.getBoundingClientRect().width + 1 || getComputedStyle(label).whiteSpace !== "nowrap" || getComputedStyle(label).textOverflow === "ellipsis" ? [label.textContent] : [];
    }));
    await expect.poll(clippedHeaders).toEqual([]);
    const loadedGeometry = await geometry();
    if (entry.path === "/admin/refunds") {
      const copy = table.locator("tbody tr").first().locator("td").first().getByRole("button");
      const fullReference = await copy.textContent();
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await copy.click();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(fullReference?.trim());
    }

    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    let hold = true;
    await page.route("**/*", async (route) => {
      const request = route.request();
      if (hold && (request.url().includes("/api/") || (request.method() === "POST" && request.headers()["next-action"]))) await gate;
      await route.fallback();
    });
    try {
      await page.locator('main [data-slot="data-table"]').getByRole("button", { name: "Làm mới", exact: true }).click();
      const firstCell = table.locator("tbody tr").first().locator("td").first();
      await expect(firstCell.locator('[data-slot="skeleton"]').first()).toBeVisible();
      const blocks = await firstCell.locator('[data-slot="skeleton"]').evaluateAll((elements) => elements.map((element) => {
        const bounds = element.getBoundingClientRect();
        return { width: bounds.width, height: bounds.height };
      }));
      expect(blocks.some((block) => block.width >= 32 && block.height >= 32)).toBe(entry.hasImage);
      await expect(firstCell.locator('[data-slot="skeleton"]')).toHaveCount(entry.blocks);
      expect(await geometry()).toEqual(loadedGeometry);
    } finally {
      hold = false;
      release();
    }
    await page.waitForLoadState("networkidle");
    expect(await geometry()).toEqual(loadedGeometry);
  });
}


for (const route of ["/admin/payouts", "/admin/refunds", "/admin/orders", "/own/orders"]) {
  test(`table important values remain complete and skeleton uses the same columns ${route}`, async ({ page, context }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    const role = route.startsWith("/admin") ? "adm" : "own";
    const profile = await prepareCalendar(page, context, { financialOverrides: { amount: Number.MAX_SAFE_INTEGER, rentalAmount: Number.MAX_SAFE_INTEGER, platformFeeAmount: Number.MAX_SAFE_INTEGER, finalDeductionAmount: Number.MAX_SAFE_INTEGER } });
    await prepare(page, context, role);
    await page.goto(route);
    const table = page.locator('main [data-slot="data-table"] table').first();
    await expect(table.locator("tbody tr").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    const clippedImportant = () => table.locator('[data-slot="data-table-cell-content"][data-truncate="false"]').evaluateAll((contents) => contents.flatMap((content) => {
      const cell = content.closest("td")!;
      const style = getComputedStyle(cell);
      const innerWidth = cell.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const bounds = content.getBoundingClientRect();
      return bounds.width > innerWidth + 1 || getComputedStyle(content).textOverflow === "ellipsis" ? [{ id: (content as HTMLElement).dataset.columnId, text: content.textContent, width: bounds.width, innerWidth }] : [];
    }));
    await expect.poll(clippedImportant).toEqual([]);
    const statuses = table.locator('[data-column-id="status"][data-slot="data-table-cell-content"] [data-slot="badge"]');
    expect(await statuses.count()).toBeGreaterThan(0);
    for (const badge of await statuses.all()) {
      const geometry = await badge.evaluate((node) => ({ textOverflow: getComputedStyle(node).textOverflow, visible: node.scrollWidth <= node.clientWidth + 1 }));
      expect(geometry.textOverflow).not.toBe("ellipsis");
      expect(geometry.visible).toBe(true);
    }
    const columns = () => table.locator("thead th").evaluateAll((cells) => cells.map((cell) => Math.round(cell.getBoundingClientRect().width)));
    const before = await columns();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**/*", async (handler) => {
      const request = handler.request();
      if (request.method() === "POST" && request.headers()["next-action"]) await gate;
      await handler.fallback();
    });
    try {
      await page.locator('main [data-slot="data-table"]').getByRole("button", { name: "Làm mới", exact: true }).click();
      await expect(table.locator('tbody [data-slot="skeleton"]').first()).toBeVisible();
      expect(await columns()).toEqual(before);
      await expect(table.locator('[data-slot="data-table-image-skeleton"]')).toHaveCount(0);
    } finally { release(); }
    await expect(table.locator('[data-slot="data-table-cell-content"]').first()).toBeVisible();
    await expect.poll(clippedImportant).toEqual([]);
    expect(await columns()).toEqual(before);
    // Keep the request profile alive for this table's full lifecycle.
    expect((await profile.inspect()).ownerCalendarRequests).toHaveLength(0);
  });
}

for (const emptyWarehouse of [false, true]) {
test(`SSR calendar and notifications do not fetch again on hub connection or focus (empty: ${emptyWarehouse})`, async ({ page, context }) => {
  const profile = await prepareCalendar(page, context, { emptyWarehouse });
  const sockets: WebSocketRoute[] = [];
  const calendarSockets: WebSocketRoute[] = [];
  const reads: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/api/v1/notifications") || path.endsWith("/api/v1/notifications/unread-count")) reads.push(path);
  });
  await page.route("**/api/v1/notifications/hubs/inbox/negotiate?*", (route) => route.fulfill({ json: { negotiateVersion: 1, connectionId: "notifications-test", connectionToken: "notifications-test", availableTransports: [{ transport: "WebSockets", transferFormats: ["Text"] }] } }));
  await page.routeWebSocket("**/api/v1/notifications/hubs/inbox?*", (socket) => {
    socket.onMessage((message) => { if (String(message).includes('"protocol"')) { socket.send("{}\x1e"); sockets.push(socket); } });
  });
  await page.route("**/api/v1/rental/hubs/orders/negotiate?*", (route) => route.fulfill({ json: { negotiateVersion: 1, connectionId: "calendar-empty-test", connectionToken: "calendar-empty-test", availableTransports: [{ transport: "WebSockets", transferFormats: ["Text"] }] } }));
  await page.routeWebSocket("**/api/v1/rental/hubs/orders?*", (socket) => {
    socket.onMessage((message) => { if (String(message).includes('"protocol"')) { socket.send("{}\x1e"); calendarSockets.push(socket); } });
  });
  await page.goto("/own/products/calendar");
  if (emptyWarehouse) await expect(page.getByText("Bạn chưa có thiết bị nào", { exact: true })).toBeVisible();
  else await expect(page.getByTestId("equipment-timeline").locator("[data-asset-id]")).toHaveCount(8);
  await expect.poll(() => calendarSockets.length).toBe(1);
  await expect.poll(() => sockets.length).toBe(1);
  await page.waitForLoadState("networkidle");
  expect(reads).toEqual([]);
  await page.evaluate(() => { window.dispatchEvent(new Event("focus")); document.dispatchEvent(new Event("visibilitychange")); });
  await page.waitForTimeout(500);
  expect(reads).toEqual([]);
  expect((await profile.inspect()).ownerCalendarRequests).toHaveLength(1);
  sockets[0].send(JSON.stringify({ type: 1, target: "NotificationInboxChanged", arguments: [{}] }) + "\x1e");
  await expect.poll(() => reads.length).toBe(1);
  expect(reads[0]).toMatch(/unread-count$/);
  await page.getByRole("button", { name: /^Thông báo \(/ }).click();
  await expect.poll(() => reads.filter((path) => path.endsWith("/notifications")).length).toBe(1);
});

}

test("empty SSR catalog options are not fetched a second time on the client", async ({ page, context }) => {
  await prepare(page, context, "own", "empty");
  const profileId = randomUUID();
  const profileUrl = `${fixtureBase}/__dashboard-profile?id=${profileId}`;
  await page.request.post(profileUrl, { data: { loadingRequests: [] } });
  await context.addCookies([{ name: "dashboard_profile", value: profileId, domain: "127.0.0.1", path: "/" }]);
  await page.goto("/own/products");
  await page.waitForLoadState("networkidle");
  const calls = (await (await page.request.get(profileUrl)).json()).loadingRequests as Array<{ path: string }>;
  expect(calls.filter((call) => call.path === "/api/v1/catalog/brands")).toHaveLength(1);
  expect(calls.filter((call) => call.path === "/api/v1/catalog/equipment-types")).toHaveLength(1);
});

test("warehouse bootstrap and policy share SSR data and conflict reload fetches each resource once", async ({ page, context }) => {
  await prepare(page, context, "own");
  const claims = Buffer.from(JSON.stringify({ sub: uuid(1), roles: ["own"], p: ["inventory.asset.manage"], exp: Math.floor(Date.now() / 1000) + 86400 })).toString("base64url");
  const token = `eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.${claims}.fixture`;
  const profileId = randomUUID();
  const profileUrl = `${fixtureBase}/__dashboard-profile?id=${profileId}`;
  await page.request.post(profileUrl, { data: { delays: { loading: 200 }, failures: {}, loadingRequests: [], forcePolicyConflict: true } });
  await context.addCookies([
    ...["accessToken", "refreshToken"].map((name) => ({ name, value: token, domain: "127.0.0.1", path: "/" })),
    { name: "dashboard_profile", value: profileId, domain: "127.0.0.1", path: "/" },
  ]);
  const readCalls = async () => (await (await page.request.get(profileUrl)).json()).loadingRequests as Array<{ path: string; method: string }>;
  await page.goto("/own/account?section=delivery-policy");
  await page.waitForLoadState("networkidle");
  const form = page.getByTestId("warehouse-delivery-policy-form");
  await expect(form).toBeVisible();
  const initialCalls = await readCalls();
  expect(initialCalls.filter((call) => call.path === "/api/v1/inventory/warehouse/me")).toHaveLength(1);
  expect(initialCalls.filter((call) => call.path.endsWith("delivery-policy"))).toHaveLength(1);
  const marker = await form.evaluate((element) => { element.setAttribute("data-session-marker", "keep"); return "keep"; });
  await form.getByRole("button", { name: "Lưu chính sách giao nhận", exact: true }).click();
  const reload = form.getByRole("button", { name: "Tải lại dữ liệu mới nhất", exact: true });
  await expect(reload).toBeVisible();
  await reload.click();
  await expect(reload).toHaveCount(0);
  await expect(form).toHaveAttribute("data-session-marker", marker);
  const calls = await readCalls();
  expect(calls.filter((call) => call.path === "/api/v1/inventory/warehouse/me" && call.method === "GET")).toHaveLength(2);
  expect(calls.filter((call) => call.path.endsWith("delivery-policy") && call.method === "GET")).toHaveLength(2);
  await form.getByRole("button", { name: "Lưu chính sách giao nhận", exact: true }).click();
  await expect(page.getByText("Đã cập nhật chính sách giao nhận thành công.", { exact: true })).toBeVisible();
  await expect(form).toHaveAttribute("data-session-marker", marker);
  expect((await (await page.request.get(profileUrl)).json()).policySavedVersion).toBe(2);
});

async function prepareCalendar(page: Page, context: BrowserContext, settings: Record<string, unknown> = {}) {
  await prepare(page, context, "own");
  const id = randomUUID();
  const url = `${fixtureBase}/__dashboard-profile?id=${id}`;
  await context.addCookies([{ name: "dashboard_profile", value: id, domain: "127.0.0.1", path: "/" }]);
  const configure = async (data: Record<string, unknown>) => { expect((await page.request.post(url, { data })).ok()).toBe(true); };
  await configure({ ownerCalendarRequests: [], ownerCalendarWrites: [], ...settings });
  return { configure, inspect: async () => (await page.request.get(url)).json() };
}

test("owner calendar uses SSR once and filters real assets without replacing warehouse statistics", async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const profile = await prepareCalendar(page, context);
  await page.goto("/own/products/calendar");
  const timeline = page.getByTestId("equipment-timeline");
  await expect(timeline.locator("[data-asset-id]")).toHaveCount(8);
  await page.waitForLoadState("networkidle");
  expect((await profile.inspect()).ownerCalendarRequests).toHaveLength(1);
  await expect(timeline).not.toContainText("Dữ liệu mẫu");
  const stats = timeline.locator("dl").first();
  await expect(stats).toContainText("Tổng thiết bị vật lý");
  expect(await stats.locator("dd").evaluateAll((cells) => cells.map((cell) => cell.firstChild?.textContent?.trim()))).toEqual(["8", "4", "1", "1", "2"]);
  await timeline.getByRole("button", { name: "Ngày", exact: true }).click();
  await expect(timeline.getByText("Cả ngày", { exact: true })).toBeVisible();
  await timeline.getByRole("combobox", { name: "Lọc theo trạng thái" }).selectOption("blocked");
  await expect(timeline.locator("[data-asset-id]")).toHaveCount(1);
  expect(await stats.locator("dd").evaluateAll((cells) => cells.map((cell) => cell.firstChild?.textContent?.trim()))).toEqual(["8", "4", "1", "1", "2"]);
  const search = timeline.getByRole("textbox", { name: "Tìm thiết bị hoặc số serial" });
  await search.fill("no-matching-device");
  await expect(timeline.getByText("Không tìm thấy thiết bị", { exact: true })).toBeVisible();
  await expect(timeline.getByText("Bạn chưa có thiết bị nào", { exact: true })).toHaveCount(0);
  await timeline.getByRole("button", { name: "Xóa bộ lọc", exact: true }).last().click();
  await expect(timeline.locator("[data-asset-id]")).toHaveCount(8);
  await expect(timeline.getByText("Cả ngày", { exact: true })).toHaveCount(1);
  await expect(timeline.getByText("Cả ngày", { exact: true })).toBeVisible();
  await expect(timeline).not.toContainText("08:00");
  const layout = await inspectLayout(page);
  expect(layout.document).toBeLessThanOrEqual(layout.viewport + 1);
  expect(layout.clipped).toEqual([]);
});

for (const width of [320, 1440]) {
  test(`owner calendar product scope and warehouse empty wording at ${width}px`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 1000 });
    const profile = await prepareCalendar(page, context, { productQuantity: 1 });
    await page.goto(`/own/products/${uuid(6)}`);
    expect((await profile.inspect()).ownerCalendarRequests).toHaveLength(0);
    await page.getByRole("button", { name: "Lịch sử dụng", exact: true }).click();
    const timeline = page.getByTestId("equipment-timeline");
    await expect(timeline.locator("[data-asset-id]")).toHaveCount(1);
    expect((await profile.inspect()).ownerCalendarRequests[0].listingId).toBe(uuid(6));
    expect((await profile.inspect()).ownerCalendarRequests).toHaveLength(1);
    const layout = await inspectLayout(page);
    expect(layout.document).toBeLessThanOrEqual(width + 1);
    expect(layout.clipped).toEqual([]);
    await profile.configure({ emptyWarehouse: true });
    await page.goto("/own/products/calendar");
    await expect(timeline.getByText("Bạn chưa có thiết bị nào", { exact: true })).toBeVisible();
    await expect(timeline.getByRole("button", { name: "Thêm khoảng chặn", exact: true })).toBeDisabled();
    await expect(timeline.getByRole("button", { name: "Xóa bộ lọc", exact: true })).toHaveCount(0);
    await expect(timeline).not.toContainText("NaN");
  });
}

test("owner calendar product timeline stays tall and scrolls in both directions on a short desktop", async ({ page, context }) => {
  await page.setViewportSize({ width: 1366, height: 680 });
  await prepareCalendar(page, context, { productQuantity: 25 });
  await page.goto(`/own/products/${uuid(6)}`);
  await page.getByRole("button", { name: "Lịch sử dụng", exact: true }).click();

  const timeline = page.getByTestId("equipment-timeline");
  const scroll = timeline.getByTestId("timeline-scroll");
  await expect(scroll.locator("[data-asset-id]")).toHaveCount(20);
  await timeline.getByRole("button", { name: "Tháng", exact: true }).click();
  await expect(scroll).not.toHaveAttribute("aria-busy", "true");
  expect((await scroll.boundingBox())!.height).toBeGreaterThanOrEqual(380);

  await scroll.scrollIntoViewIfNeeded();
  await scroll.hover({ position: { x: 350, y: 110 } });
  expect(await scroll.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeGreaterThan(0);
  await page.mouse.wheel(0, 290);
  await expect.poll(() => scroll.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await page.mouse.wheel(260, 0);
  await expect.poll(() => scroll.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
});

for (const settings of [{ calendarApiFailure: 503 }, { invalidCalendarResponse: true }]) {
  test(`owner calendar distinguishes API failure from empty warehouse ${JSON.stringify(settings)}`, async ({ page, context }) => {
    const profile = await prepareCalendar(page, context, settings);
    await page.goto("/own/products/calendar");
    const timeline = page.getByTestId("equipment-timeline");
    await expect(timeline.getByText("Chưa tải được lịch thiết bị", { exact: true })).toBeVisible();
    await expect(timeline.getByText("Bạn chưa có thiết bị nào", { exact: true })).toHaveCount(0);
    await expect(timeline.getByText("Không tìm thấy thiết bị", { exact: true })).toHaveCount(0);
    await profile.configure({ calendarApiFailure: null, invalidCalendarResponse: false });
    await timeline.getByRole("alert").getByRole("button", { name: "Tải lại", exact: true }).click();
    await expect(timeline.locator("[data-asset-id]")).toHaveCount(8);
    await profile.configure({ calendarApiFailure: 503 });
    await timeline.getByRole("button", { name: "Tải lại", exact: true }).click();
    await expect(timeline.getByRole("alert")).toBeVisible();
    await expect(timeline.locator("[data-asset-id]")).toHaveCount(8);
  });
}

test("owner calendar keeps page independent counts and does not invent per-model aggregates", async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const profile = await prepareCalendar(page, context, { productQuantity: 25 });
  await page.goto("/own/products/calendar");
  const timeline = page.getByTestId("equipment-timeline");
  await expect(timeline.locator("[data-asset-id]")).toHaveCount(20);
  await expect(timeline.getByText("Đang hiển thị 20/25 máy", { exact: true })).toBeVisible();
  await timeline.getByRole("tab", { name: "Theo model", exact: true }).click();
  await expect(timeline.getByTitle("Chưa có tổng hợp đầy đủ cho nhóm này.").first()).toContainText("—");
  await timeline.getByRole("tab", { name: "Theo thiết bị", exact: true }).click();
  await timeline.getByRole("button", { name: "Trang sau", exact: true }).click();
  await expect(timeline.locator("[data-asset-id]")).toHaveCount(5);
  await expect(timeline.locator('[data-asset-id="' + uuid(100) + '"]')).toBeVisible();
  expect((await profile.inspect()).ownerCalendarRequests.at(-1).page).toBe("2");
  expect(await timeline.locator("dl").first().locator("dd").evaluateAll((cells) => cells.map((cell) => cell.firstChild?.textContent?.trim()))).toEqual(["25", "21", "1", "1", "2"]);
});

test("owner calendar displays open rentals and technical holds even when Rental metadata is unavailable", async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const profile = await prepareCalendar(page, context, { openEndedRental: true });
  await page.goto("/own/products/calendar");
  const timeline = page.getByTestId("equipment-timeline");
  await timeline.locator(`[data-event-id="${uuid(500)}"]`).click();
  await page.getByRole("dialog", { name: /SERIAL-0-1$/ }).getByRole("button", { name: "Xem chi tiết", exact: true }).click();
  const details = page.getByRole("dialog", { name: "Chi tiết lịch thiết bị", exact: true });
  await expect(details).toContainText("Chưa thu hồi");
  await expect(details).toContainText("Khách thuê riêng");
  await expect(details).toContainText("Người nhận máy riêng");
  await expect(details.getByRole("button", { name: "Sửa khoảng chặn", exact: true })).toHaveCount(0);
  await details.getByRole("button", { name: "Đóng", exact: true }).first().click();
  await profile.configure({ metadataIncomplete: true });
  await timeline.getByRole("button", { name: "Tải lại", exact: true }).click();
  await expect(timeline).not.toContainText("Chưa tải đủ thông tin đơn thuê");
  await expect(timeline).not.toContainText("Chưa kết nối cập nhật trực tiếp");
  await expect(timeline.locator(`[data-event-id="${uuid(500)}"]`)).toBeVisible();
  await expect(timeline.locator(`[data-event-id="${uuid(501)}"]`)).toBeVisible();
  await timeline.locator(`[data-event-id="${uuid(501)}"]`).click();
  await page.getByRole("dialog", { name: /SERIAL-0-2$/ }).getByRole("button", { name: "Xem chi tiết", exact: true }).click();
  await expect(details).toContainText("Hạn tạm giữ máy");
});

test("owner calendar persists blocks with real IDs, versions and stale write protection", async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const profile = await prepareCalendar(page, context);
  await page.goto("/own/products/calendar");
  const timeline = page.getByTestId("equipment-timeline");
  await expect(timeline.locator("[data-asset-id]")).toHaveCount(8);
  await timeline.getByRole("button", { name: "Thêm khoảng chặn", exact: true }).click();
  const create = page.getByRole("dialog", { name: "Thêm khoảng chặn", exact: true });
  await create.getByRole("combobox", { name: /Chọn máy/ }).selectOption(uuid(80));
  await create.getByRole("combobox", { name: /Lý do chặn lịch/ }).selectOption("Maintenance");
  await create.getByRole("button", { name: "Tạo khoảng chặn", exact: true }).click();
  await expect(create.getByRole("alert")).toContainText("Máy đã có lịch");
  await create.getByRole("combobox", { name: /Chọn máy/ }).selectOption(uuid(84));
  await create.getByLabel("Ghi chú", { exact: true }).fill("Bảo trì từ giao diện");
  await create.getByRole("button", { name: "Tạo khoảng chặn", exact: true }).click();
  await expect(create).toHaveCount(0);
  const blockId = (await profile.inspect()).ownerBlocks.find((block: { note: string }) => block.note === "Bảo trì từ giao diện").id;
  const bar = timeline.locator(`[data-event-id="${blockId}"]`);
  await expect(bar).toBeVisible();
  await bar.click();
  await page.getByRole("dialog", { name: /SERIAL-0-5$/ }).getByRole("button", { name: "Xem chi tiết", exact: true }).click();
  const details = page.getByRole("dialog", { name: "Chi tiết lịch thiết bị", exact: true });
  await details.getByRole("button", { name: "Sửa khoảng chặn", exact: true }).click();
  const edit = page.getByRole("dialog", { name: "Sửa khoảng chặn", exact: true });
  await expect(edit.getByRole("combobox", { name: /Chọn máy/ })).toBeDisabled();
  await expect(edit.getByRole("combobox", { name: /Chọn máy/ })).toHaveValue(uuid(84));
  await expect(edit.getByLabel("Ghi chú", { exact: true })).toHaveAttribute("maxlength", "500");
  await profile.configure({ forceStaleWrite: true });
  await edit.getByRole("button", { name: "Lưu khoảng chặn", exact: true }).click();
  await expect(edit.getByRole("button", { name: "Lưu khoảng chặn", exact: true })).toBeDisabled();
  await edit.getByRole("button", { name: "Đọc lại dữ liệu mới nhất", exact: true }).click();
  await expect(edit.getByRole("button", { name: "Lưu khoảng chặn", exact: true })).toBeEnabled();
  await edit.getByRole("combobox", { name: /Lý do chặn lịch/ }).selectOption("Inspection");
  await edit.getByRole("button", { name: "Lưu khoảng chặn", exact: true }).click();
  await expect(edit).toHaveCount(0);
  await expect(bar).toContainText("Kiểm định");
  await bar.click();
  await page.getByRole("dialog", { name: /SERIAL-0-5$/ }).getByRole("button", { name: "Xem chi tiết", exact: true }).click();
  await details.getByRole("button", { name: "Xóa khoảng chặn", exact: true }).click();
  await page.getByRole("dialog", { name: "Xóa khoảng chặn lịch?", exact: true }).getByRole("button", { name: "Xóa khoảng chặn", exact: true }).click();
  await expect(bar).toHaveCount(0);
  const writes = (await profile.inspect()).ownerCalendarWrites;
  expect(writes.map((write: { method: string }) => write.method)).toEqual(["POST", "POST", "PATCH", "PATCH", "DELETE"]);
  expect(writes[2].body.expectedVersion).toBe(1);
  expect(writes[3].body.expectedVersion).toBe(2);
  expect(writes[4].query.expectedVersion).toBe("3");
  await page.reload();
  await expect(bar).toHaveCount(0);
});

test("owner calendar uses SSR until SignalR data changes, deduplicates events and follows up during a read", async ({ page, context }) => {
  test.setTimeout(100_000);
  const profile = await prepareCalendar(page, context);
  const connections: WebSocketRoute[] = [];
  await page.route("**/api/v1/rental/hubs/orders/negotiate?*", (route) => route.fulfill({ json: { negotiateVersion: 1, connectionId: "calendar-test", connectionToken: "calendar-test", availableTransports: [{ transport: "WebSockets", transferFormats: ["Text"] }] } }));
  await page.routeWebSocket("**/api/v1/rental/hubs/orders?*", (socket) => {
    socket.onMessage((message) => { if (String(message).includes('"protocol"')) { socket.send("{}\x1e"); connections.push(socket); } });
  });
  await page.goto("/own/products/calendar");
  const timeline = page.getByTestId("equipment-timeline");
  await expect(timeline.locator("[data-asset-id]")).toHaveCount(8);
  await expect.poll(() => connections.length).toBe(1);
  await page.waitForTimeout(600);
  expect((await profile.inspect()).ownerCalendarRequests).toHaveLength(1);
  const send = (eventId: string) => connections.at(-1)!.send(JSON.stringify({ type: 1, target: "InventoryCalendarChanged", arguments: [{ eventId, listingId: uuid(6), assetIds: [], from: null, to: null, changeType: "BlockUpdated", occurredAt: new Date().toISOString() }] }) + "\x1e");
  const first = randomUUID();
  send(first); send(first); send(randomUUID());
  await expect.poll(async () => (await profile.inspect()).ownerCalendarRequests.length).toBe(2);
  await profile.configure({ ownerCalendarDelay: 1200 });
  send(randomUUID());
  await expect.poll(async () => (await profile.inspect()).ownerCalendarRequests.length).toBe(3);
  send(randomUUID());
  await expect.poll(async () => (await profile.inspect()).ownerCalendarRequests.length).toBe(4);
  await expect(timeline.locator("[data-asset-id]")).toHaveCount(8);
  await profile.configure({ ownerCalendarDelay: 0 });
  // No periodic refetch, including across both former 30-second polling ticks.
  await page.waitForTimeout(1500);
  const before = (await profile.inspect()).ownerCalendarRequests.length;
  await page.clock.install();
  await page.clock.fastForward(65_000);
  expect((await profile.inspect()).ownerCalendarRequests.length).toBe(before);
  connections.at(-1)!.close({ code: 1006, reason: "fixture reconnect" });
  await page.clock.fastForward(3000);
  await expect.poll(() => connections.length).toBe(2);
  await page.clock.fastForward(300);
  await expect.poll(async () => (await profile.inspect()).ownerCalendarRequests.length).toBe(before + 1);
});


test("owner calendar opens only the selected machine when an allocation spans multiple machines", async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await prepareCalendar(page, context, { sharedAllocation: true });
  await page.goto("/own/products/calendar");
  const timeline = page.getByTestId("equipment-timeline");
  const second = timeline.locator(`[data-asset-id="${uuid(84)}"]`);
  await second.locator(`[data-event-id="${uuid(500)}"]`).click();
  await expect(page.getByRole("dialog", { name: /SERIAL-0-5$/ })).toBeVisible();
  await expect(page.getByRole("dialog", { name: /SERIAL-0-1$/ })).toHaveCount(0);
  await page.getByRole("dialog", { name: /SERIAL-0-5$/ }).getByRole("button", { name: "Xem chi tiết", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Chi tiết lịch thiết bị", exact: true })).toContainText("SERIAL-0-5");
});


test("owner calendar upcoming blocks load canonical versions outside the filtered asset page", async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await prepareCalendar(page, context);
  await page.goto("/own/products/calendar");
  const timeline = page.getByTestId("equipment-timeline");
  await timeline.getByRole("textbox", { name: "Tìm thiết bị hoặc số serial" }).fill("PHU-");
  await expect(timeline.locator("[data-asset-id]")).toHaveCount(3);
  await timeline.getByRole("button", { name: "Xem tất cả (2)", exact: true }).click();
  const upcoming = page.getByRole("dialog", { name: "Sự kiện sắp tới", exact: true });
  await upcoming.locator(`[data-upcoming-id="${uuid(600)}"]`).click();
  const details = page.getByRole("dialog", { name: "Chi tiết lịch thiết bị", exact: true });
  await expect(details).toContainText("Kiểm định máy");
  await details.getByRole("button", { name: "Sửa khoảng chặn", exact: true }).click();
  const edit = page.getByRole("dialog", { name: "Sửa khoảng chặn", exact: true });
  await expect(edit.getByRole("combobox", { name: /Chọn máy/ })).toHaveValue(uuid(80));
  await expect(edit.getByRole("combobox", { name: /Chọn máy/ })).toBeDisabled();
  await expect(edit.getByRole("combobox", { name: /Lý do chặn lịch/ })).toHaveValue("Inspection");
});


test("owner calendar hover does not render the entire timeline or request data", async ({ page, context }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.addInitScript(() => {
    const state = { renders: 0, gridRenders: 0 };
    Object.assign(window, { calendarRenderProbe: state });
    Object.assign(window, { __REACT_DEVTOOLS_GLOBAL_HOOK__: {
      supportsFiber: true,
      inject: () => 1,
      onCommitFiberRoot: (_id: number, root: { current: unknown }) => {
        type Fiber = { memoizedProps?: { initialResult?: unknown; initialParams?: unknown; onToggleAll?: unknown; equipmentGroups?: unknown; events?: unknown }; flags: number; child?: Fiber; sibling?: Fiber };
        const visit = (fiber?: Fiber) => {
          if (!fiber) return;
          if (fiber.memoizedProps?.initialResult && fiber.memoizedProps?.initialParams && (fiber.flags & 1)) state.renders++;
          if (fiber.memoizedProps?.onToggleAll && fiber.memoizedProps?.equipmentGroups && fiber.memoizedProps?.events && (fiber.flags & 1)) state.gridRenders++;
          visit(fiber.child); visit(fiber.sibling);
        };
        visit(root.current as Fiber);
      },
      onCommitFiberUnmount: () => {},
      checkDCE: () => {},
    } });
  });
  const profile = await prepareCalendar(page, context);
  await page.goto("/own/products/calendar");
  await page.waitForLoadState("networkidle");
  const renders = () => page.evaluate(() => (window as unknown as { calendarRenderProbe: { renders: number } }).calendarRenderProbe.renders);
  const before = await renders();
  expect(before).toBeGreaterThan(0);
  const initialCalls = (await profile.inspect()).ownerCalendarRequests.length;
  const timeline = page.getByTestId("equipment-timeline");
  const rental = timeline.locator(`[data-event-id="${uuid(500)}"]`);
  const block = timeline.locator(`[data-event-id="${uuid(601)}"]`);
  await rental.hover();
  await expect(page.getByRole("dialog", { name: /SERIAL-0-1$/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await block.hover();
  await expect(page.getByRole("dialog", { name: /SERIAL-0-3$/ })).toBeVisible();
  await expect(page.getByRole("dialog", { name: /SERIAL-0-1$/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  const after = await renders();
  await testInfo.attach("calendar-render-probe", { body: JSON.stringify({ before, after, apiCalls: (await profile.inspect()).ownerCalendarRequests.length }), contentType: "application/json" });
  expect((await profile.inspect()).ownerCalendarRequests.length).toBe(initialCalls);
  expect(after).toBe(before);
  const gridRenders = () => page.evaluate(() => (window as unknown as { calendarRenderProbe: { gridRenders: number } }).calendarRenderProbe.gridRenders);
  const beforeGrid = await gridRenders();
  expect(beforeGrid).toBeGreaterThan(0);
  const search = timeline.getByRole("textbox", { name: "Tìm thiết bị hoặc số serial" });
  await search.fill("M");
  expect(await gridRenders()).toBe(beforeGrid);
  await search.fill("");
  await rental.click();
  await page.getByRole("dialog", { name: /SERIAL-0-1$/ }).getByRole("button", { name: "Xem chi tiết", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Chi tiết lịch thiết bị", exact: true })).toBeVisible();
  expect(await gridRenders()).toBe(beforeGrid);
});


test("owner calendar renders SSR machines before a slow category filter completes", async ({ page, context }) => {
  const profile = await prepareCalendar(page, context, { calendarCategoryDelay: 4000 });
  await page.goto("/own/products/calendar", { waitUntil: "commit" });
  const timeline = page.getByTestId("equipment-timeline");
  await expect(timeline.locator("[data-asset-id]")).toHaveCount(8);
  expect((await profile.inspect()).calendarCategoriesPending).toBe(true);
  const filter = timeline.getByRole("combobox", { name: "Lọc theo danh mục" });
  await expect(filter).toBeDisabled();
  await expect(filter).toBeEnabled({ timeout: 10_000 });
  expect((await profile.inspect()).ownerCalendarRequests).toHaveLength(1);
});


for (const width of [320, 1440]) {
  test(`owner calendar streams one initial skeleton and keeps the grid during refetch at ${width}px`, async ({ page, context }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    const profile = await prepareCalendar(page, context, { ownerCalendarDelay: 2000 });
    await page.goto("/own/products/calendar", { waitUntil: "commit" });
    const skeleton = page.getByTestId("equipment-timeline-skeleton");
    await expect(skeleton).toBeVisible();
    await expect(skeleton).toHaveCount(1);
    const layout = await inspectLayout(page);
    expect(layout.document).toBeLessThanOrEqual(width + 1);
    await page.screenshot({ path: testInfo.outputPath("initial-calendar-skeleton.png") });
    const timeline = page.getByTestId("equipment-timeline");
    await expect(timeline.locator("[data-asset-id]")).toHaveCount(8);
    await expect(skeleton).toHaveCount(0);
    expect((await profile.inspect()).ownerCalendarRequests).toHaveLength(1);
    const first = timeline.locator("[data-asset-id]").first();
    await first.evaluate((node) => node.setAttribute("data-session-marker", "retained"));
    await timeline.getByRole("button", { name: "Tải lại", exact: true }).click();
    await expect(timeline.getByTestId("timeline-scroll")).toHaveAttribute("aria-busy", "true");
    await expect(timeline.locator("[data-asset-id]")).toHaveCount(8);
    await expect(first).toHaveAttribute("data-session-marker", "retained");
    await expect(skeleton).toHaveCount(0);
    await expect(timeline.getByTestId("timeline-scroll")).not.toHaveAttribute("aria-busy", "true");
    await expect(first).toHaveAttribute("data-session-marker", "retained");
    expect((await profile.inspect()).ownerCalendarRequests).toHaveLength(2);
  });
}

test("owner calendar keeps previous rows and dates while changing filters and the visible period", async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const profile = await prepareCalendar(page, context);
  await page.goto("/own/products/calendar");
  const timeline = page.getByTestId("equipment-timeline");
  const scroll = timeline.getByTestId("timeline-scroll");
  await expect(timeline.locator("[data-asset-id]")).toHaveCount(8);
  const [{ snapshotDate, to }] = (await profile.inspect()).ownerCalendarRequests;
  const inspectionDate = new Date(Date.parse(snapshotDate) + 3 * 86_400_000).toISOString().slice(0, 10);
  await profile.configure({ ownerCalendarDelay: 1500 });
  await timeline.getByRole("combobox", { name: "Lọc theo trạng thái" }).selectOption("blocked");
  await expect(scroll).toHaveAttribute("aria-busy", "true");
  await expect(scroll.locator(":scope > [inert]")).toHaveCount(1);
  await expect(timeline.locator("[data-asset-id]")).toHaveCount(8);
  await expect(timeline.locator('[data-slot="skeleton"]')).toHaveCount(0);
  await expect(timeline.locator("[data-asset-id]")).toHaveCount(inspectionDate <= to ? 2 : 1);
  await expect(scroll).not.toHaveAttribute("inert", "");
  await timeline.getByRole("button", { name: "Ngày", exact: true }).click();
  await expect(scroll).toHaveAttribute("aria-busy", "true");
  await expect(scroll.getByText("Cả ngày", { exact: true })).toHaveCount(0);
  await expect(scroll.getByText("Cả ngày", { exact: true })).toHaveCount(1);
  await expect(scroll).not.toHaveAttribute("aria-busy", "true");
});


for (const width of [320, 1440]) {
  test(`owner calendar shows serial numbers with ellipsis and never substitutes generated asset codes at ${width}px`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 1000 });
    const serial = "SN-" + "1234567890".repeat(12);
    const profile = await prepareCalendar(page, context, { serialNumbers: { [uuid(80)]: `  ${serial}  `, [uuid(81)]: null } });
    await page.goto("/own/products/calendar");
    const timeline = page.getByTestId("equipment-timeline");
    const row = timeline.locator(`[data-asset-id="${uuid(80)}"]`);
    const label = row.getByTitle(serial, { exact: true });
    await expect(label).toHaveText(serial);
    await label.scrollIntoViewIfNeeded();
    await expect(label).toBeVisible();
    const style = await label.evaluate((node) => ({ whiteSpace: getComputedStyle(node).whiteSpace, textOverflow: getComputedStyle(node).textOverflow, clipped: node.scrollWidth > node.clientWidth, height: node.getBoundingClientRect().height }));
    expect(style.whiteSpace).toBe("nowrap");
    expect(style.textOverflow).toBe("ellipsis");
    expect(style.clipped).toBe(true);
    expect(style.height).toBeLessThanOrEqual(24);
    await expect(timeline.locator(`[data-asset-id="${uuid(81)}"]`)).toContainText("Chưa có thông tin serial");
    await expect(timeline).not.toContainText("MAY-001");
    await expect(timeline).not.toContainText("MAY-002");
    await row.getByRole("button", { name: `Thêm khoảng chặn cho ${serial}`, exact: true }).click();
    const drawer = page.getByRole("dialog", { name: "Thêm khoảng chặn", exact: true });
    const select = drawer.getByRole("combobox", { name: /Chọn máy/ });
    await expect(select).toHaveValue(uuid(80));
    await expect(select.locator(`option[value="${uuid(80)}"]`)).toHaveText(serial);
    await expect(select).not.toContainText("MAY-001");
    await drawer.getByRole("button", { name: "Hủy", exact: true }).click();
    await page.waitForLoadState("networkidle");
    expect((await profile.inspect()).ownerCalendarRequests).toHaveLength(1);
  });
}


for (const width of [320, 1440]) {
  test(`physical asset creation requires a serial and does not load the hidden calendar at ${width}px`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 1000 });
    const profile = await prepareCalendar(page, context, { calendarApiFailure: 503, assetCreateRequests: [] });
    await page.goto(`/own/products/${uuid(6)}`);
    await page.getByRole("button", { name: "Thêm máy vật lý", exact: true }).click();
    const drawer = page.getByRole("dialog", { name: "Thêm máy vật lý", exact: true });
    const serial = drawer.locator("#own-asset-serial");
    await expect(serial).toHaveAttribute("required", "");
    await expect(drawer.locator('label[for="own-asset-serial"] .text-error')).toHaveText("*");
    await expect(drawer).not.toContainText("không bắt buộc");
    expect((await profile.inspect()).ownerCalendarRequests).toHaveLength(0);
    const submit = drawer.getByRole("button", { name: "Thêm máy", exact: true });
    await submit.click();
    await expect(drawer.getByText("Vui lòng nhập số serial.", { exact: true })).toBeVisible();
    await serial.fill("   ");
    await submit.click();
    await expect(drawer.getByText("Vui lòng nhập số serial.", { exact: true })).toBeVisible();
    expect((await profile.inspect()).assetCreateRequests).toHaveLength(0);
    await serial.fill("  SN-PHYSICAL-001  ");
    await submit.click();
    await expect(drawer).toHaveCount(0);
    expect((await profile.inspect()).assetCreateRequests).toEqual([{ serialNumber: "SN-PHYSICAL-001" }]);
    expect((await profile.inspect()).ownerCalendarRequests).toHaveLength(0);
  });
}

for (const width of [320, 1440]) {
  test(`deduction acceptance uses app confirmation and preserves errors at ${width}px`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 900 });
    await prepare(page, context, "cus");
    const profileId = randomUUID();
    const profileUrl = `${fixtureBase}/__dashboard-profile?id=${profileId}`;
    await page.request.post(profileUrl, { data: { deductionStatus: "SUBMITTED" } });
    await context.addCookies([{ name: "dashboard_profile", value: profileId, domain: "127.0.0.1", path: "/" }]);
    const nativeDialogs: string[] = [];
    page.on("dialog", async (dialog) => { nativeDialogs.push(dialog.message()); await dialog.dismiss(); });
    const decisions: unknown[] = [];
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**/api/v1/rental/items/*/deductions/response", async (route) => {
      decisions.push(route.request().postDataJSON());
      if (decisions.length === 1) {
        await route.fulfill({ status: 409, json: { title: "DEDUCTION_CONFLICT", detail: "Đề xuất đã thay đổi. Vui lòng kiểm tra lại." } });
        return;
      }
      await gate;
      await page.request.post(profileUrl, { data: { deductionStatus: "ACCEPTED" } });
      await route.fulfill({ status: 200, json: { deductionProposalId: uuid(90), rentalItemId: uuid(10), proposalStatus: "ACCEPTED", finalDeductionAmount: 1000, respondedAt: new Date().toISOString(), itemStatus: "PENDING_SETTLEMENT" } });
    });
    await page.goto(`/orders/${uuid(12)}`);
    const card = page.getByTestId("deduction-card");
    await expect(card).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(card).toHaveCSS("font-size", "14px");
    const open = card.getByRole("button", { name: "Đồng ý trừ cọc", exact: true });
    await open.click();
    const confirm = page.getByRole("dialog", { name: "Xác nhận khấu trừ tiền cọc", exact: true });
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText(/1[.,]000\s*VND/);
    expect(decisions).toHaveLength(0);
    await confirm.getByRole("button", { name: "Hủy", exact: true }).click();
    expect(decisions).toHaveLength(0);
    await card.getByRole("button", { name: "Khiếu nại đề xuất", exact: true }).click();
    const dispute = page.getByRole("dialog", { name: "Khiếu nại đề xuất khấu trừ cọc", exact: true });
    await expect(dispute.getByRole("textbox", { name: /Lý do khiếu nại/ })).toBeVisible();
    await dispute.getByRole("button", { name: "Hủy", exact: true }).click();
    await open.click();
    await confirm.getByRole("button", { name: "Đồng ý trừ cọc", exact: true }).click();
    await expect(page.getByText("Đề xuất đã thay đổi. Vui lòng kiểm tra lại.", { exact: true })).toBeVisible();
    await expect(confirm).toBeVisible();
    await expect(confirm.getByRole("button", { name: "Đồng ý trừ cọc", exact: true })).toBeEnabled();
    await confirm.getByRole("button", { name: "Đồng ý trừ cọc", exact: true }).click();
    await expect(confirm.getByRole("button", { name: "Đang xử lý...", exact: true })).toBeDisabled();
    await expect(confirm.getByRole("button", { name: "Hủy", exact: true })).toBeDisabled();
    await expect.poll(() => decisions.length).toBe(2);
    release();
    await expect(confirm).toHaveCount(0);
    await expect(card).toContainText("Đã đồng ý khấu trừ tiền cọc");
    await expect(card).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    expect(decisions).toEqual([{ decision: "ACCEPT" }, { decision: "ACCEPT" }]);
    expect(nativeDialogs).toEqual([]);
    const layout = await inspectLayout(page);
    expect(layout.document).toBeLessThanOrEqual(width + 1);
    expect(layout.clipped).toEqual([]);
  });
}

for (const deductionStatus of ["DISPUTED", "RESOLVED"]) {
  test(`deduction ${deductionStatus} has a neutral background`, async ({ page, context }) => {
    await prepare(page, context, "cus");
    const profileId = randomUUID();
    await page.request.post(`${fixtureBase}/__dashboard-profile?id=${profileId}`, { data: { deductionStatus } });
    await context.addCookies([{ name: "dashboard_profile", value: profileId, domain: "127.0.0.1", path: "/" }]);
    await page.goto(`/orders/${uuid(12)}`);
    await expect(page.getByTestId("deduction-card")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  });
}

async function scrollAndSelect(page: Page, context: BrowserContext, list: Locator, input: "wheel" | "touch") {
  const { x, y, width, height } = (await list.boundingBox())!;
  if (input === "wheel") {
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.wheel(0, 360);
  } else {
    const client = await context.newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", fraction: number) =>
      client.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x: x + width / 2, y: y + height * fraction }],
      });
    await touch("touchStart", 0.85);
    for (const fraction of [0.7, 0.55, 0.4, 0.25, 0.1]) await touch("touchMove", fraction);
    await touch("touchEnd", 0);
    await client.detach();
  }

  await expect.poll(() => list.evaluate((element) => element.scrollTop)).toBeGreaterThan(36);
  const selected = await list.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
      ?.closest('[role="option"]')?.textContent;
  });
  expect(selected).toBeTruthy();
  await list.getByRole("option", { name: selected!, exact: true }).click();
  return selected!;
}

for (const input of ["wheel", "touch"] as const) {
  test(`public ward list scrolls and accepts a selection with ${input}`, async ({ page, context }) => {
    await page.setViewportSize(input === "wheel" ? { width: 1440, height: 900 } : { width: 390, height: 640 });
    await prepare(page, context, "guest");
    await page.goto("/");
    const areaButton = page.getByRole("button", { name: /^Khu vực:/ }).first();
    await areaButton.click();
    const areaDialog = page.getByRole("dialog", { name: "Chọn khu vực bạn đang tìm kiếm" });
    await areaDialog.getByRole("button", { name: "Hồ Chí Minh", exact: true }).click();
    const wardField = areaDialog.getByRole("combobox", { name: "Phường / Xã", exact: true });
    await wardField.click();
    const list = page.getByRole("listbox", { name: "Phường / Xã" });
    if (input === "wheel") {
      await page.keyboard.press("End");
      await expect(list.getByRole("option").last()).toBeInViewport();
      await page.keyboard.press("Escape");
      await expect(list).toHaveCount(0);
      await expect(wardField).toBeFocused();
      await wardField.click();
    }
    const firstOption = list.getByRole("option").first();
    await expect(firstOption).toBeInViewport();

    const selected = await scrollAndSelect(page, context, list, input);
    await expect(wardField).toHaveText(selected!);
    await areaDialog.getByRole("button", { name: "Xác nhận", exact: true }).click();
    await expect(areaButton).toHaveAccessibleName(new RegExp(selected!));
  });
}

for (const input of ["wheel", "touch"] as const) {
  test(`product catalog dropdowns scroll and select with ${input}`, async ({ page, context }) => {
    await page.setViewportSize(input === "wheel" ? { width: 1440, height: 900 } : { width: 390, height: 640 });
    await prepare(page, context, "own", "catalog-options");
    await page.goto("/own/products");
    await page.getByRole("button", { name: "Thêm sản phẩm", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Thêm sản phẩm" });

    for (const name of ["Loại thiết bị", "Thương hiệu"]) {
      const field = dialog.getByRole("combobox", { name: new RegExp(`^${name}`) });
      if (input === "touch") await field.tap();
      else await field.click();
      const list = dialog.getByRole("listbox", { name, exact: true });
      await expect(list.getByRole("option")).toHaveCount(20);
      if (input === "touch") await expect(list).toBeFocused();
      const selected = await scrollAndSelect(page, context, list, input);
      await expect(field).toHaveText(selected);
    }
  });
}

test("product dropdowns switch directly and support keyboard search and selection", async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await prepare(page, context, "own", "catalog-options");
  await page.goto("/own/products");
  await page.getByRole("button", { name: "Thêm sản phẩm", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Thêm sản phẩm" });
  const type = dialog.getByRole("combobox", { name: /^Loại thiết bị/ });
  const brand = dialog.getByRole("combobox", { name: /^Thương hiệu/ });
  await type.click();
  await expect(dialog.getByRole("listbox", { name: "Loại thiết bị" })).toBeVisible();
  await brand.click();
  await expect(type).toHaveAttribute("aria-expanded", "false");
  const brands = dialog.getByRole("listbox", { name: "Thương hiệu" });
  const search = dialog.getByRole("combobox", { name: /tìm.*thương hiệu/i });
  await expect(search).toBeFocused();
  await search.fill("khong co thuong hieu nay");
  await expect(brands.getByRole("status")).toBeVisible();
  await search.fill("thuong hieu");
  await search.press("Home");
  expect(await search.evaluate((el: HTMLInputElement) => el.selectionStart)).toBe(0);
  await search.press("ArrowDown");
  await search.press("Enter");
  await expect(brand).toHaveText("Thương hiệu thiết bị chuyên dụng 2");
  await expect(brand).toBeFocused();
  await brand.press("ArrowDown");
  await expect(brands.getByRole("option", { selected: true })).toHaveText("Thương hiệu thiết bị chuyên dụng 2");
  await search.press("Escape");
  await expect(brands).toHaveCount(0);
  await expect(brand).toBeFocused();
  await type.press("ArrowDown");
  const searchType = dialog.getByRole("combobox", { name: /tìm.*loại thiết bị/i });
  await expect(searchType).toBeFocused();
  await searchType.press("Tab");
  await expect(brand).toBeFocused();
  await expect(type).toHaveAttribute("aria-expanded", "false");
  await brand.press("ArrowDown");
  await search.press("Shift+Tab");
  await expect(type).toBeFocused();
});

test("equipment type drawer confirms publishing and allows retry without losing edits", async ({ page, context }) => {
  await prepare(page, context, "adm", "catalog-status");
  const profileUrl = `${fixtureBase}/__dashboard-profile?id=${randomUUID()}`;
  await page.request.post(profileUrl, { data: { rejectPublish: true } });
  await context.addCookies([{
    name: "dashboard_profile", value: new URL(profileUrl).searchParams.get("id")!,
    domain: "127.0.0.1", path: "/",
  }]);
  await page.goto("/admin/catalog/equipment-types");
  await page.getByRole("button", { name: "Xem và sửa loại thiết bị", exact: true }).click();
  const drawer = page.getByRole("dialog", { name: "Chi tiết loại thiết bị" });
  const changeStatus = drawer.getByRole("button", { name: "Đổi trạng thái" });
  await expect(drawer.getByText("Nháp", { exact: true })).toBeVisible();
  const name = drawer.getByRole("textbox", { name: /^Tên loại thiết bị/ });
  await name.fill("Thay đổi chưa lưu");

  await changeStatus.press("Enter");
  const publishItem = drawer.getByRole("menuitem", { name: "Công khai" });
  await expect(publishItem).toBeFocused();
  await publishItem.press("Enter");
  const confirmation = page.getByRole("dialog", { name: "Công khai loại thiết bị?" });
  await confirmation.getByRole("button", { name: "Hủy" }).click();
  expect((await (await page.request.get(profileUrl)).json()).publishRequests).toBeUndefined();

  await changeStatus.click();
  await publishItem.click();
  const publish = confirmation.getByRole("button", { name: "Công khai" });
  await publish.click();
  await expect(page.getByText("Chưa thể công khai loại thiết bị.", { exact: true })).toBeVisible();
  await publish.click();

  await expect(drawer.getByText("Đang hoạt động", { exact: true })).toBeVisible();
  await changeStatus.click();
  await expect(drawer.getByRole("menuitem", { name: "Khóa", exact: true })).toBeVisible();
  await expect(name).toHaveValue("Thay đổi chưa lưu");
  expect((await (await page.request.get(profileUrl)).json()).publishRequests).toBe(2);
});

test("search suggestions keep hover and wheel scrolling inside the popup", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 390 });
  await prepare(page, context, "guest");
  await page.goto("/");
  const input = page.locator("[data-equipment-search-input]");
  await page.evaluate(() => window.scrollTo(0, 240));
  await input.click();

  const list = page.getByRole("listbox", { name: "Gợi ý cho bạn" });
  const third = list.getByRole("option", { name: "Thiết bị gợi ý 3" });
  const last = list.getByRole("option", { name: "Thiết bị gợi ý 6" });
  await expect(last).toBeAttached();
  const pageScroll = await page.evaluate(() => window.scrollY);
  expect(pageScroll).toBeGreaterThan(0);

  // Move over the visible part of the third option without letting Playwright scroll it.
  const { x, y, width, height } = (await list.boundingBox())!;
  const thirdBounds = (await third.boundingBox())!;
  expect(thirdBounds.y).toBeLessThan(y + height);
  expect(thirdBounds.y + thirdBounds.height).toBeGreaterThan(y + height);
  await page.mouse.move(x + width / 2, y + height - 5);
  await expect(third).toHaveAttribute("aria-selected", "true");
  expect(await list.evaluate((element) => element.scrollTop)).toBe(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(pageScroll);

  await input.press("ArrowUp");
  await input.press("ArrowUp");
  await input.press("ArrowUp");
  await expect(last).toHaveAttribute("aria-selected", "true");
  await expect.poll(() => list.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(pageScroll);

  for (const delta of [600, -600, -600]) {
    await page.mouse.wheel(0, delta);
    await page.evaluate(() => new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    ));
    await expect.poll(() => list.evaluate((element, wheelDelta) =>
      wheelDelta > 0 ? element.scrollHeight - element.clientHeight - element.scrollTop : element.scrollTop,
    delta)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => window.scrollY)).toBe(pageScroll);
  }
  await expect(input).toBeFocused();
  await input.press("Escape");
  await expect(list).toHaveCount(0);

  await page.setViewportSize({ width: 1440, height: 480 });
  await page.goto("/rental-guide");
  await input.click();
  await expect(last).toBeInViewport();
  expect(await list.evaluate((element) => element.scrollHeight - element.clientHeight)).toBe(0);
  await page.evaluate(() => window.scrollTo(0, 240));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  const desktopScroll = await page.evaluate(() => window.scrollY);
  const desktopList = (await list.boundingBox())!;
  await page.mouse.move(desktopList.x + desktopList.width / 2, desktopList.y + desktopList.height / 2);
  await page.mouse.wheel(0, -100);
  await page.evaluate(() => new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  ));
  expect(await page.evaluate(() => window.scrollY)).toBe(desktopScroll);
  await page.mouse.move(10, 440);
  await page.mouse.wheel(0, -100);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(desktopScroll);
});

test("partner form places save draft next to continue on desktop and mobile", async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await prepare(page, context, "cus", "partner");
  await page.goto("/partner");
  await page.getByLabel("Tên doanh nghiệp").fill("Nhà cung cấp kiểm thử");
  await page.getByLabel("Mã số thuế").fill("0123456789");

  const draft = page.getByRole("button", { name: "Lưu nháp", exact: true });
  const next = page.getByRole("button", { name: "Tiếp tục", exact: true });
  const back = page.getByRole("button", { name: "Quay lại", exact: true });
  await next.click();
  await expect(page.getByRole("heading", { name: "Thông tin pháp lý" })).toBeVisible();
  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const draftBounds = (await draft.boundingBox())!;
    const nextBounds = (await next.boundingBox())!;
    const gap = nextBounds.x - draftBounds.x - draftBounds.width;
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThanOrEqual(12);
    expect(Math.abs(draftBounds.y - nextBounds.y)).toBeLessThanOrEqual(1);
    expect(nextBounds.x + nextBounds.width).toBeLessThanOrEqual(width);
  }
  await back.click();
  await expect(page.getByLabel("Tên doanh nghiệp")).toHaveValue("Nhà cung cấp kiểm thử");
});

test("admin row icons show their labels on hover and keyboard focus", async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await prepare(page, context, "adm");
  await page.goto("/admin/users");
  const row = page.getByRole("row").filter({ has: page.getByRole("button", { name: "Tạm khóa", exact: true }) }).first();
  const edit = row.getByRole("button", { name: "Xem và sửa người dùng", exact: true });
  const lock = row.getByRole("button", { name: "Tạm khóa", exact: true });
  const tooltip = page.getByRole("tooltip");

  await edit.hover();
  await expect(tooltip).toHaveText("Xem và sửa người dùng");
  await edit.focus();
  await page.keyboard.press("Tab");
  await expect(lock).toBeFocused();
  await expect(tooltip).toHaveText("Tạm khóa");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Tạm khóa người dùng?" })).toBeVisible();
});

type DashboardResource = "overview" | "revenue" | "listings";
type DashboardProfile = {
  peakAnalytics: number;
  refreshRequests: number;
  requests: Array<{
    resource: DashboardResource;
    path: string;
    granularity: string | null;
    state: "pending" | "completed" | "aborted";
  }>;
};

async function prepareDashboardProfile(page: Page, context: BrowserContext, role: string) {
  await prepare(page, context, role);
  const id = randomUUID();
  const url = `${fixtureBase}/__dashboard-profile?id=${id}`;
  await context.addCookies([{ name: "dashboard_profile", value: id, url: "http://127.0.0.1:3009" }]);
  return {
    configure: async (options: {
      delays?: Partial<Record<DashboardResource, number>>;
      failures?: Partial<Record<DashboardResource, number>>;
      refreshTokens?: boolean;
    } = {}) => {
      const response = await page.request.post(url, { data: options });
      expect(response.ok()).toBe(true);
    },
    inspect: async (): Promise<DashboardProfile> => (await page.request.get(url)).json(),
  };
}

async function prepareAnalyticsHub(page: Page) {
  const connections: WebSocketRoute[] = [];
  await page.route("**/hubs/analytics/negotiate?*", (route) => route.fulfill({
    json: {
      negotiateVersion: 1,
      connectionId: "dashboard-test",
      connectionToken: "dashboard-test",
      availableTransports: [{ transport: "WebSockets", transferFormats: ["Text"] }],
    },
  }));
  await page.routeWebSocket("**/hubs/analytics?*", (socket) => {
    socket.onMessage((message) => {
      if (String(message).includes('"protocol"')) {
        socket.send("{}\x1e");
        connections.push(socket);
      }
    });
  });
  return connections;
}

const dashboardCases = [
  { role: "adm", home: "/admin", leave: "/admin/users", title: "Tổng quan quản trị sàn", kpi: /^123\.456\s*đơn$/ },
  { role: "own", home: "/own", leave: "/own/orders", title: "Tổng quan kinh doanh", kpi: /^10\.000\s*lượt/ },
];

for (const dashboard of dashboardCases) {
  test(`dashboard ${dashboard.home} shows KPI independently and retries a failed chart`, async ({ page, context }) => {
    const profile = await prepareDashboardProfile(page, context, dashboard.role);
    await profile.configure({ delays: { revenue: 2_500, listings: 4_000 }, failures: { revenue: 503 } });
    await page.goto(dashboard.home);
    await expect(page.getByRole("heading", { name: dashboard.title })).toBeVisible();
    await expect(page.getByText(dashboard.kpi).first()).toBeVisible();
    expect((await profile.inspect()).requests.find(({ resource }) => resource === "revenue")?.state).toBe("pending");
    if (dashboard.role === "own") {
      expect((await profile.inspect()).requests.find(({ resource }) => resource === "listings")?.state).toBe("pending");
    }
    const error = page.getByRole("alert").filter({ hasText: "Không thể tải dữ liệu biểu đồ." });
    await expect(error).toBeVisible();
    await expect(page.getByText(dashboard.kpi).first()).toBeVisible();
    await profile.configure({ delays: {}, failures: {} });
    await error.getByRole("button", { name: "Thử lại" }).click();
    await expect(page.locator(".recharts-area-curve").first()).toBeVisible();
    await expect(error).toHaveCount(0);
  });

  test(`dashboard ${dashboard.home} merges realtime events and cancels old requests`, async ({ page, context }) => {
    const profile = await prepareDashboardProfile(page, context, dashboard.role);
    const connections = await prepareAnalyticsHub(page);
    await profile.configure();
    await page.goto(dashboard.home);
    await expect(page.locator(".recharts-area-curve").first()).toBeVisible();
    await expect.poll(() => connections.length).toBe(1);
    await expect(page.getByRole("button", { name: "Làm mới", exact: true })).toBeEnabled();
    const analytics = async () => (await profile.inspect()).requests.filter(({ resource }) => resource !== "listings");
    const initial = (await analytics()).length;
    expect(initial).toBe(2);
    const sendEvent = (id: number) => connections.at(-1)!.send(JSON.stringify({
      type: 1,
      target: "AnalyticsDataChanged",
      arguments: [{ eventId: String(id), data: { scope: id % 2 === 0 ? "Finance" : "Rental" } }],
    }) + "\x1e");

    await profile.configure({ delays: { overview: 1_500, revenue: 1_500 } });
    sendEvent(0);
    await expect.poll(async () => (await analytics()).length).toBe(initial + 2);
    for (let id = 1; id <= 9; id++) sendEvent(id);
    await expect.poll(async () => (await analytics()).filter(({ state }) => state === "completed").length).toBe(initial + 4);
    expect((await profile.inspect()).peakAnalytics).toBe(2);

    await profile.configure({ delays: {} });
    await connections[0].close({ code: 1011, reason: "Simulated disconnect" });
    await expect.poll(() => connections.length).toBe(2);
    await expect.poll(async () => (await analytics()).filter(({ state }) => state === "completed").length).toBe(initial + 6);

    await profile.configure({ delays: { revenue: 30_000 } });
    await page.getByRole("button", { name: "Theo tuần" }).click();
    await expect.poll(async () => (await analytics()).find(({ granularity }) => granularity === "week")?.state).toBe("pending");
    await profile.configure({ delays: {} });
    await page.getByRole("button", { name: "Theo tháng" }).click();
    await expect.poll(async () => (await analytics()).find(({ granularity }) => granularity === "week")?.state).toBe("aborted");
    await expect.poll(async () => (await analytics()).find(({ granularity }) => granularity === "month")?.state).toBe("completed");

    await profile.configure({ delays: { overview: 30_000, revenue: 30_000 } });
    sendEvent(10);
    const countPending = async () => (await analytics()).filter(({ state }) => state === "pending").length;
    await expect.poll(countPending).toBe(2);
    await page.locator(`a[href="${dashboard.leave}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`${dashboard.leave}$`));
    await expect.poll(countPending).toBe(0);
    expect((await analytics()).slice(-2).map(({ state }) => state)).toEqual(["aborted", "aborted"]);
  });

  test(`dashboard ${dashboard.home} does not poll data while its hubs are unavailable`, async ({ page, context }) => {
    const profile = await prepareDashboardProfile(page, context, dashboard.role);
    await profile.configure();
    await page.clock.install();
    let notificationReads = 0;
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (path.endsWith("/api/v1/notifications") || path.endsWith("/api/v1/notifications/unread-count")) {
        notificationReads += 1;
      }
    });

    await page.goto(dashboard.home);
    await expect(page.locator(".recharts-area-curve").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    const refresh = page.getByRole("button", { name: "Làm mới", exact: true });
    await expect(refresh).toBeEnabled();
    const initialReads = dashboard.role === "own" ? 3 : 2;
    expect((await profile.inspect()).requests).toHaveLength(initialReads);
    const initialNotificationReads = notificationReads;

    await page.clock.runFor(125_000);
    expect((await profile.inspect()).requests).toHaveLength(initialReads);
    expect(notificationReads).toBe(initialNotificationReads);
    await expect(page.getByText(dashboard.kpi).first()).toBeVisible();

    await refresh.click();
    await expect.poll(async () => (await profile.inspect()).requests.length).toBe(initialReads * 2);
    await expect(refresh).toBeEnabled();
  });
}

test("dashboard bounds a stalled upstream response", async ({ page, context }) => {
  const profile = await prepareDashboardProfile(page, context, "adm");
  await profile.configure();
  const successful = await page.request.get("/api/backend/api/v1/analytics/revenue");
  expect(successful.headers()["cache-control"]).toBe("private, no-store");

  await profile.configure({ delays: { revenue: 30_000 } });
  const response = await page.request.get("/api/backend/api/v1/analytics/revenue", { timeout: 20_000 });
  expect(response.status()).toBe(504);
  expect(await response.json()).toMatchObject({ code: "DASHBOARD_DATA_TIMEOUT" });
  await expect.poll(async () => (await profile.inspect()).requests.at(-1)?.state).toBe("aborted");
});

test("dashboard requests share one session refresh and retry with the rotated cookies", async ({ page, context }) => {
  const profile = await prepareDashboardProfile(page, context, "own");
  await profile.configure({ failures: { overview: 401, revenue: 401 }, refreshTokens: true });
  const [overviewResponse, revenueResponse] = await Promise.all([
    page.request.get("/api/backend/api/v1/analytics/me/overview"),
    page.request.get("/api/backend/api/v1/analytics/me/revenue"),
  ]);
  expect(overviewResponse.status()).toBe(200);
  expect(revenueResponse.status()).toBe(200);
  expect(overviewResponse.headers()["cache-control"]).toBe("private, no-store");
  expect((await profile.inspect()).refreshRequests).toBe(1);
  expect((await context.cookies()).find(({ name }) => name === "refreshToken")?.value).toMatch(/^rotated-/);
});

for (const locale of ["vi", "en"]) {
  const screens = [
    { name: "public desktop", path: "/", role: "customer", width: 1440, label: locale === "en" ? "Customer" : "Khách hàng" },
    { name: "public mobile", path: "/", role: "customer", width: 320 },
    { name: "auth", path: "/login", role: "guest", width: 320 },
    { name: "supplier", path: "/own", role: "own", width: 1440, label: locale === "en" ? "Equipment Owner" : "Chủ thiết bị" },
    { name: "admin", path: "/admin", role: "adm", width: 320 },
    { name: "supplier profile", path: "/own/account?section=profile", role: "own", width: 1440 },
  ];
  for (const screen of screens) {
    test(`locale hydration ${locale} ${screen.name}`, async ({ page, context }) => {
      await page.setViewportSize({ width: screen.width, height: 844 });
      await prepare(page, context, screen.role, "data", locale);
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error" && /hydrat|react\.dev\/errors\/(418|425)/i.test(message.text())) errors.push(message.text());
      });
      await page.goto(screen.path);
      await page.waitForLoadState("networkidle");
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      if (screen.label) await expect(page.getByText(screen.label, { exact: true }).first()).toBeVisible();
      expect(errors).toEqual([]);
      const languageControls = page.locator('[aria-label="Chọn ngôn ngữ"], [aria-label="Select language"]');
      await expect(languageControls).toHaveCount(0);
      if (screen.name === "public mobile") {
        await page.getByRole("button", { name: locale === "en" ? "Open menu" : "Mở menu", exact: true }).click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await expect(languageControls).toHaveCount(0);
        await expect(page.getByRole("button", { name: /^(Tiếng Việt|English)$/, exact: true })).toHaveCount(0);
      }
    });
  }
}

test.describe("management table desktop pointer", () => {
  test.use({ hasTouch: false, isMobile: false });

  test("alternates full rows and highlights the hovered row", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/test-responsive?view=table");

    const rows = page.locator("[data-row-stripes] tbody tr");
    const first = rows.nth(0).locator("td");
    const second = rows.nth(1).locator("td");
    await expect(rows).toHaveCount(12);
    await page.mouse.move(1, 1);
    for (const cell of await first.all()) {
      await expect(cell).toHaveCSS("background-color", "rgb(255, 255, 255)");
    }
    for (const cell of await second.all()) {
      await expect(cell).toHaveCSS("background-color", "rgb(245, 247, 249)");
    }

    await second.first().hover();
    for (const cell of await second.all()) {
      await expect(cell).toHaveCSS("background-color", "rgb(241, 245, 249)");
    }
    await expect(first.first()).toHaveCSS("background-color", "rgb(255, 255, 255)");
  });
});

for (const width of [320, 390, 768, 1440]) {
  for (const route of routes) {
    test(`${width}px/data ${route.path}`, async ({ page, context }, testInfo) => {
      await page.setViewportSize({ width, height: 844 });
      await prepare(page, context, route.role);
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(route.path);
      await expect(page.locator("main").last()).toBeVisible();
      await page.waitForLoadState("networkidle");
      await expect(page.locator("body")).not.toContainText("Application error");
      if (route.path === "/own/products/calendar") {
        const scroll = page.getByTestId("timeline-scroll");
        expect((await scroll.boundingBox())!.height).toBeGreaterThan(150);
        await scroll.scrollIntoViewIfNeeded();
        await expect(scroll.locator("[data-asset-id]").first()).toBeVisible();
      }
      if (route.path === "/own/warehouse") {
        await expect(page.getByRole("heading", { name: "Thông tin địa chỉ kho", exact: true })).toBeVisible();
      }
      if (route.path === "/admin" && width < 640) {
        const dateFields = page.locator('input[type="date"]');
        await expect(dateFields).toHaveCount(2);
        for (const field of await dateFields.all()) {
          expect((await field.boundingBox())!.width, "Native date fields need room for the year and calendar icon").toBeGreaterThanOrEqual(180);
        }
      }
      if (/^\/(admin|own)\/(users|organizations|orders|refunds|payouts|return-requests|products|catalog\/[^/]+)$/.test(route.path)) {
        const row = page.locator("table tbody tr").first();
        await expect(row).toBeVisible();
        await expect(page.locator('[data-slot="data-table-state"]')).toHaveCount(0);
        const actions = row.getByRole("cell").last().locator("button, a");
        await expect(actions.first()).toBeVisible();
        for (const action of await actions.all()) {
          await expect(action).toHaveAccessibleName(/\S/);
          await expect(action).toHaveText("");
          await expect(action.locator('svg[aria-hidden="true"]')).toBeVisible();
          await expect(action).toHaveCSS("border-top-width", "0px");
        }
        if (route.path.startsWith("/admin/catalog/") || ["/admin/users", "/own/products"].includes(route.path)) {
          await expect(actions.first().locator("svg.lucide-pencil")).toBeVisible();
        } else if (["/admin/organizations", "/admin/orders", "/own/orders"].includes(route.path)) {
          await expect(actions.first().locator("svg.lucide-eye")).toBeVisible();
        }
      }
      expect(errors, route.path).toEqual([]);
      const layout = await inspectLayout(page);
      await testInfo.attach("layout", { body: JSON.stringify({ route, ...layout }), contentType: "application/json" });
      expect(layout.document, route.path).toBeLessThanOrEqual(width + 1);
      expect(layout.clipped, route.path).toEqual([]);
    });
  }
}

const stateRoutes = routes.filter(({ path }) => /^\/(admin|own)\/(users|organizations|catalog\/[^/]+|products|orders|return-requests|refunds|payouts|notifications)$/.test(path) || path === "/orders" || path === "/notifications" || path === "/account" || path === "/search");
for (const state of ["empty", "error"]) {
  for (const route of stateRoutes) {
    test(`320px/${state} ${route.path}`, async ({ page, context }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await prepare(page, context, route.role, state);
      await page.goto(route.path);
      await expect(page.locator("main").last()).toBeVisible();
      if (/^\/(admin|own)\/(users|organizations|orders|refunds|payouts|return-requests|products|catalog\/[^/]+)$/.test(route.path)) {
        const statePanel = route.path === "/own/orders" && state === "error"
          ? page.locator('main [role="alert"]')
          : page.locator('[data-slot="data-table-state"]');
        await expect(statePanel).toBeVisible();
        await expect(statePanel.getByRole("button", { name: "Thử lại", exact: true })).toHaveCount(state === "error" ? 1 : 0);
      } else {
        await page.waitForLoadState("networkidle");
      }
      await expect(page.locator("body")).not.toContainText("Application error");
      const layout = await inspectLayout(page);
      expect(layout.document).toBeLessThanOrEqual(321);
      expect(layout.clipped).toEqual([]);
    });
  }
}

const modalCases = [
  { path: "/admin/users", role: "adm", button: "Thêm người dùng", exact: true },
  { path: "/admin/users", role: "adm", button: "Xem và sửa người dùng", exact: true },
  { path: "/admin/organizations", role: "adm", button: "Xem chi tiết tổ chức", exact: true },
  { path: "/admin/catalog/brands", role: "adm", button: "Thêm thương hiệu", exact: true },
  { path: "/admin/catalog/brands", role: "adm", button: "Xem và sửa thương hiệu", exact: true },
  { path: "/admin/catalog/categories", role: "adm", button: "Thêm danh mục", exact: true },
  { path: "/admin/catalog/categories", role: "adm", button: "Xem và sửa danh mục", exact: true },
  { path: "/admin/catalog/equipment-types", role: "adm", button: "Thêm loại thiết bị", exact: true },
  { path: "/admin/catalog/equipment-types", role: "adm", button: "Xem và sửa loại thiết bị", exact: true },
  { path: "/admin/orders", role: "adm", button: "Xem chi tiết đơn", exact: false },
  { path: "/admin/return-requests", role: "adm", button: "Xem chi tiết yêu cầu", exact: false },
  { path: "/admin/refunds", role: "adm", button: "Chuyển tiền hoàn cọc", exact: true },
  { path: "/admin/payouts", role: "adm", button: "Chuyển tiền chi trả", exact: true },
  { path: "/own/products", role: "own", button: "Thêm sản phẩm", exact: true },
  { path: `/own/products/${uuid(6)}`, role: "own", button: "Sửa thông tin sản phẩm", exact: true },
  { path: "/own/orders", role: "own", button: "Xem chi tiết", exact: false },
  { path: "/account?section=addresses", role: "cus", button: "Thêm địa chỉ", exact: true },
  { path: "/account?section=bank-accounts", role: "cus", button: "Thêm tài khoản", exact: true },
  { path: "/account?section=security", role: "cus", button: "Đổi mật khẩu", exact: true },
  { path: "/account?section=addresses", role: "cus", button: "Sửa địa chỉ của", exact: false },
  { path: "/account?section=addresses", role: "cus", button: "Xóa địa chỉ của", exact: false },
  { path: "/account?section=bank-accounts", role: "cus", button: "Sửa tài khoản", exact: false },
  { path: "/account?section=bank-accounts", role: "cus", button: "Xóa tài khoản", exact: false },
  { path: `/own/products/assets?productId=${uuid(6)}`, role: "own", button: "Thêm máy vật lý", exact: true },
  { path: `/own/products/assets?productId=${uuid(6)}`, role: "own", button: "Xem chi tiết và sửa máy vật lý", exact: true },
];
for (const viewport of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
  for (const entry of modalCases) {
    test(`${viewport.width}px/dialog ${entry.path} ${entry.button}`, async ({ page, context }, testInfo) => {
      await page.setViewportSize(viewport);
      await prepare(page, context, entry.role);
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(entry.path);
      await page.waitForLoadState("networkidle");
      const trigger = page.getByRole("button", { name: entry.button, exact: entry.exact }).first();
      if (entry.button === "Xem chi tiết và sửa máy vật lý") {
        await expect(trigger.locator("svg.lucide-pencil")).toBeVisible();
      }
      await trigger.click();
      const dialog = page.getByRole("dialog").last();
      await expect(dialog).toBeVisible();
      await page.waitForLoadState("networkidle");
      if (/^\/admin\/(refunds|payouts)$/.test(entry.path)) {
        const amount = dialog.locator('[data-slot="financial-amount"]');
        await expect(amount).toBeVisible();
        const lines = await amount.evaluate((element) => element.getBoundingClientRect().height / parseFloat(getComputedStyle(element).lineHeight));
        expect(lines, "The amount and currency should remain readable on one line").toBeLessThanOrEqual(1.1);
      }
      const check = async () => {
        const bounds = await dialog.boundingBox();
        expect(bounds!.x).toBeGreaterThanOrEqual(0);
        expect(bounds!.y).toBeGreaterThanOrEqual(0);
        expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width + 1);
        expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height + 1);
        const layout = await inspectLayout(page);
        await testInfo.attach("dialog-layout", { body: JSON.stringify(layout), contentType: "application/json" });
        expect(layout.document).toBeLessThanOrEqual(viewport.width + 1);
        expect(layout.clipped).toEqual([]);
      };
      await check();
      for (const tab of await dialog.getByRole("tab").all()) {
        await tab.click();
        await page.waitForTimeout(150);
        await check();
      }
      const fields = dialog.locator('input:visible:not([type=checkbox]):not([type=radio]):not([type=file]), textarea:visible');
      if (await fields.count()) {
        await fields.last().scrollIntoViewIfNeeded();
        await expect(fields.last()).toBeInViewport();
      }
      expect(errors).toEqual([]);
    });
  }
}

for (const width of [320, 390, 844]) {
  test(`${width}px/enum catalog option inputs remain readable`, async ({ page, context }, testInfo) => {
    await page.setViewportSize({ width, height: width === 844 ? 390 : 568 });
    await prepare(page, context, "adm");
    await page.goto("/admin/catalog/equipment-types");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Thêm loại thiết bị", exact: true }).click();
    await page.getByRole("dialog").getByRole("tab", { name: "Thông số kỹ thuật", exact: true }).click();
    await page.locator("#spec-field-0-type").selectOption("enum");
    await page.getByRole("button", { name: "Thêm lựa chọn", exact: true }).click();
    const value = page.locator("#spec-option-0-0-value");
    const label = page.locator("#spec-option-0-0-label");
    await value.fill("CONG_SUAT_1000_KW");
    await label.fill("Công suất định mức 1000kW");
    await value.scrollIntoViewIfNeeded();
    const valueBounds = await value.boundingBox();
    const labelBounds = await label.boundingBox();
    expect(valueBounds!.width).toBeGreaterThanOrEqual(180);
    expect(labelBounds!.width).toBeGreaterThanOrEqual(180);
    if (width < 640) expect(labelBounds!.y).toBeGreaterThan(valueBounds!.y);
    else expect(labelBounds!.y).toEqual(valueBounds!.y);
    await label.scrollIntoViewIfNeeded();
    await expect(label).toBeInViewport({ ratio: 1 });
    const layout = await inspectLayout(page);
    expect(layout.document).toBeLessThanOrEqual(width + 1);
    expect(layout.clipped).toEqual([]);
    await testInfo.attach("enum-layout", { body: await page.screenshot(), contentType: "image/png" });
  });
}

for (const role of ["cus", "own"]) {
  const sections = role === "cus" ? ["profile", "security", "addresses", "bank-accounts", "reviews"] : ["organization", "warehouse", "delivery-policy", "bank-accounts", "profile", "security"];
  for (const section of sections) {
    test(`320px/tab ${role} ${section}`, async ({ page, context }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await prepare(page, context, role);
      await page.goto(`${role === "own" ? "/own" : ""}/account?section=${section}`);
      await page.waitForLoadState("networkidle");
      if (section === "warehouse") {
        await expect(page.getByRole("heading", { name: "Thông tin địa chỉ kho", exact: true })).toBeVisible();
      }
      if (section === "delivery-policy") {
        await expect(page.getByTestId("warehouse-delivery-policy-form")).toBeVisible();
      }
      const selected = page.locator('nav a[aria-current="page"]');
      await expect(selected).toBeInViewport();
      const layout = await inspectLayout(page);
      expect(layout.document).toBeLessThanOrEqual(321);
      expect(layout.clipped).toEqual([]);
    });
  }
}
