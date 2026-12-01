import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { expect, test, type Page, type BrowserContext, type WebSocketRoute } from "@playwright/test";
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
    await expect(wardField).toHaveText(selected!);
    await areaDialog.getByRole("button", { name: "Xác nhận", exact: true }).click();
    await expect(areaButton).toHaveAccessibleName(new RegExp(selected!));
  });
}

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
}

test("dashboard polls after a hub outage and bounds a stalled upstream response", async ({ page, context }) => {
  const profile = await prepareDashboardProfile(page, context, "adm");
  await page.clock.install();
  await profile.configure();
  await page.goto("/admin");
  await expect(page.getByRole("button", { name: "Làm mới", exact: true })).toBeEnabled();
  await expect.poll(async () => (await profile.inspect()).requests.length).toBe(2);
  await page.clock.fastForward(61_000);
  await expect.poll(async () => (await profile.inspect()).requests.length).toBe(4);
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
