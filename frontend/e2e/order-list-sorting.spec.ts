import { expect, test } from "@playwright/test";

test.skip(!process.env.E2E_ORDER_SORTING, "Uses the isolated backend from playwright.order-sorting.config.ts");

const backend = "http://127.0.0.1:3016";
type RecordedRequest = { path: string; query: Record<string, string> };

test.beforeEach(async ({ request }) => {
  await request.post(`${backend}/__reset`);
});

for (const [view, path] of [
  ["supplier", "/api/v1/rental/supplier/sub-orders"],
  ["admin", "/api/v1/rental/admin/orders"],
]) {
  test(`${view}: NEWEST default, page reset and filters preserved on both sort directions`, async ({ page, request }) => {
    const latest = async () => ((await (await request.get(`${backend}/__requests`)).json()) as RecordedRequest[]).filter((entry) => entry.path === path).at(-1)?.query;
    await page.goto(`/test-order-lists?view=${view}`);
    const table = page.getByRole("table");
    const sort = page.getByRole("combobox", { name: "Sắp xếp theo thời gian" });
    await expect(sort).toHaveValue("NEWEST");
    await expect(table.getByRole("row").nth(1)).toContainText("24");
    await expect.poll(async () => (await latest())?.sort).toBe("NEWEST");
    await page.getByRole("combobox", { name: "Lọc trạng thái đơn thuê" }).selectOption("COMPLETED");
    await page.getByRole("button", { name: "Trang sau", exact: true }).click();
    await expect.poll(async () => (await latest())?.page ?? (await latest())?.Page).toBe("2");
    await sort.selectOption("OLDEST");
    await expect.poll(async () => (await latest())?.sort).toBe("OLDEST");
    await expect.poll(async () => (await latest())?.page ?? (await latest())?.Page).toBe("1");
    await expect.poll(async () => (await latest())?.status ?? (await latest())?.Status).toBe("COMPLETED");
    await expect(table.getByRole("row").nth(1)).toContainText(view === "supplier" ? "DH-SUPPLIER-01" : "DH-SORT-01");
    await page.getByRole("button", { name: "Trang sau", exact: true }).click();
    await expect.poll(async () => (await latest())?.page ?? (await latest())?.Page).toBe("2");
    await sort.selectOption("NEWEST");
    await expect.poll(async () => (await latest())?.sort).toBe("NEWEST");
    await expect.poll(async () => (await latest())?.page ?? (await latest())?.Page).toBe("1");
    await expect(table.getByRole("row").nth(1)).toContainText("24");
  });
}

test("supplier list and pending detail stay idle until explicitly refreshed", async ({ page }) => {
  await page.clock.install();
  let listRequests = 0;
  let detailRequests = 0;
  let pendingOrder: Record<string, unknown> = {};
  const endpoint = "**/api/backend/api/v1/rental/supplier/sub-orders";
  await page.route(`${endpoint}?*`, async (route) => {
    listRequests += 1;
    if (listRequests > 1) {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    const body = await response.json();
    pendingOrder = { ...body.items[0], status: "PAID", delivery: null };
    body.items[0] = pendingOrder;
    await route.fulfill({ response, json: body });
  });
  await page.route(`${endpoint}/*`, async (route) => {
    detailRequests += 1;
    await route.fulfill({ json: pendingOrder });
  });

  await page.goto("/test-order-lists?view=supplier");
  const firstRow = page.getByRole("table").getByRole("row").nth(1);
  await expect(firstRow).toContainText("DH-SUPPLIER-24");

  await page.clock.fastForward(95_000);
  await page.clock.runFor(500);
  expect(listRequests).toBe(1);
  await expect(firstRow).toContainText("DH-SUPPLIER-24");

  await firstRow.getByRole("button", { name: /Xem chi tiết đơn/ }).click();
  const drawer = page.getByRole("dialog", { name: "Chi tiết đơn thuê của tổ chức" });
  await expect(drawer.getByRole("button", { name: "Nhận đơn", exact: true })).toBeVisible();
  expect(detailRequests).toBe(1);

  await page.clock.fastForward(95_000);
  await page.clock.runFor(500);
  expect(detailRequests).toBe(1);
  expect(listRequests).toBe(1);

  await drawer.getByRole("button", { name: "Tải lại", exact: true }).click();
  await expect.poll(() => detailRequests).toBe(2);
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);

  await page.getByRole("button", { name: "Làm mới", exact: true }).click();
  await expect.poll(() => listRequests).toBe(2);
  await expect(firstRow).toContainText("Hoàn thành");
});

test("renter: real server page sends sort, preserves status/refund filters and URL through pagination", async ({ page, request }) => {
  const latest = async () => ((await (await request.get(`${backend}/__requests`)).json()) as RecordedRequest[]).filter((entry) => entry.path === "/api/v1/rental/orders").at(-1)?.query;
  await page.goto("/orders?status=COMPLETED&refundState=PENDING&page=2");
  await expect(page.getByRole("combobox", { name: "Sắp xếp theo thời gian" })).toHaveValue("NEWEST");
  await expect.poll(async () => (await latest())?.sort).toBe("NEWEST");
  await page.getByRole("combobox", { name: "Sắp xếp theo thời gian" }).selectOption("OLDEST");
  await expect.poll(async () => (await latest())?.sort).toBe("OLDEST");
  await expect.poll(async () => (await latest())?.page).toBe("1");
  expect(new URL(page.url()).searchParams.get("status")).toBe("COMPLETED");
  expect(new URL(page.url()).searchParams.get("refundState")).toBe("PENDING");
  await expect(page.getByRole("article").first()).toContainText("DH-SORT-01");
  await page.getByRole("link", { name: "Sau", exact: true }).click();
  await expect.poll(async () => (await latest())?.page).toBe("2");
  expect(new URL(page.url()).searchParams.get("sort")).toBe("OLDEST");
  await page.getByRole("link", { name: "Đang thuê", exact: true }).click();
  await expect.poll(async () => (await latest())?.page).toBe("1");
  expect(new URL(page.url()).searchParams.get("sort")).toBe("OLDEST");
});

for (const [view, path, code] of [
  ["payouts", "/api/v1/payment/admin/payouts", "PAYOUT-24"],
  ["refunds", "/api/v1/payment/admin/manual-refunds", "REFUND-24"],
]) {
  test(`Payment ${path}: retains newest-first server order without adding sort or using cursor fallback`, async ({ page, request }) => {
    await page.goto(`/test-order-lists?view=${view}`);
    await expect(page.getByRole("table").getByRole("row").nth(1)).toContainText(code);
    await expect(page.getByRole("combobox", { name: "Sắp xếp theo thời gian" })).toHaveCount(0);
    const requests: RecordedRequest[] = await (await request.get(`${backend}/__requests`)).json();
    const query = requests.find((entry) => entry.path === path)?.query;
    expect(query).toBeDefined();
    expect(query?.sort ?? query?.Sort).toBeUndefined();
    expect(requests.some((entry) => entry.path === "/api/v1/payment/manual-refunds")).toBe(false);
    if (view === "refunds") {
      await expect(page.getByRole("tab")).toHaveCount(0);
      await expect(page.getByRole("columnheader", { name: "Thao tác", exact: true })).toBeVisible();
      await expect(page.getByRole("table").getByRole("row").nth(1).getByRole("button", { name: "Xem chi tiết hoàn cọc", exact: true })).toBeVisible();
      expect(requests.some((entry) => entry.path === "/api/v1/rental/admin/refunds")).toBe(false);
    }
    if (view === "payouts") {
      await page.getByRole("table").getByRole("row").nth(1).getByRole("button", { name: "Xem chi tiết chi trả", exact: true }).click();
      const drawer = page.getByRole("dialog");
      await expect(drawer.getByText("Phí sàn khấu trừ:", { exact: true }).locator("..")).toContainText("- 1.000 VND");
      await expect(drawer.getByText("Khấu trừ bồi thường/phạt:", { exact: true }).locator("..")).toContainText("+ 2.000 VND");
      await expect(drawer.getByText("Thực nhận chuyển khoản:", { exact: true }).locator("..")).toContainText("11.000 VND");
    }
  });
}

test("Payment errors remain visible instead of falling back to the cursor list with different ordering", async ({ page, request }) => {
  await request.post(`${backend}/__fail-manual-refunds`);
  await page.goto("/test-order-lists?view=refunds");
  await expect(page.getByText("Chưa thể tải danh sách hoàn tiền thử nghiệm.", { exact: true })).toBeVisible();
  const requests: RecordedRequest[] = await (await request.get(`${backend}/__requests`)).json();
  expect(requests.some((entry) => entry.path === "/api/v1/payment/admin/manual-refunds")).toBe(true);
  expect(requests.some((entry) => entry.path === "/api/v1/payment/manual-refunds")).toBe(false);
});

test("manual refund filters send supported Payment statuses and reset pagination", async ({ page, request }) => {
  await page.goto("/test-order-lists?view=refunds");
  const firstRow = page.getByRole("table").getByRole("row").nth(1);
  await expect(firstRow).toContainText("REFUND-24");
  await page.getByRole("button", { name: "Trang sau", exact: true }).click();
  await expect(firstRow).toContainText("REFUND-4");
  const filter = page.getByRole("combobox", { name: "Lọc trạng thái hoàn tiền" });

  for (const [label, status, code] of [
    ["Chờ xử lý chuyển khoản", "PendingManualRefund", "REFUND-23"],
    ["Đã hoàn thực tế", "Completed", "REFUND-24"],
    ["Tất cả trạng thái", "ALL", "REFUND-24"],
  ]) {
    await filter.click();
    await expect(page.getByRole("option", { name: "Đã tạo yêu cầu" })).toHaveCount(0);
    await page.getByRole("option", { name: label, exact: true }).click();
    await expect(filter).toContainText(label);
    await expect(firstRow).toContainText(code);
    await expect.poll(async () => {
      const requests: RecordedRequest[] = await (await request.get(`${backend}/__requests`)).json();
      return requests.filter((entry) => entry.path === "/api/v1/payment/admin/manual-refunds").at(-1)?.query;
    }).toMatchObject({ Status: status, Page: "1" });
  }
});

test("return request filter is keyboard accessible on mobile and sends only the selected criterion", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const queries: URLSearchParams[] = [];
  await page.route("**/api/backend/api/v1/rental/admin/return-requests?*", (route) => {
    queries.push(new URL(route.request().url()).searchParams);
    return route.fulfill({ json: { items: [], totalCount: 0 } });
  });
  await page.goto("/test-order-lists?view=returns");
  const filter = page.getByRole("combobox", { name: "Lọc trạng thái yêu cầu trả" });
  await expect(filter).toContainText("Tất cả yêu cầu trả");
  await expect.poll(() => queries.length).toBe(1);
  await filter.press("ArrowDown");
  const list = page.getByRole("listbox");
  await expect(list).toBeFocused();
  await list.press("ArrowDown");
  await list.press("Enter");
  await expect(filter).toContainText("Có bất đồng");
  await expect.poll(() => queries.at(-1)?.get("Disputed")).toBe("true");
  expect(queries.at(-1)?.has("Overdue")).toBe(false);

  await filter.click();
  await page.getByRole("option", { name: "Quá hạn xác nhận", exact: true }).click();
  await expect(filter).toContainText("Quá hạn xác nhận");
  await expect.poll(() => queries.at(-1)?.get("Overdue")).toBe("true");
  expect(queries.at(-1)?.has("Disputed")).toBe(false);

  await filter.click();
  await page.getByRole("option", { name: "Tất cả yêu cầu trả", exact: true }).click();
  await expect(filter).toContainText("Tất cả yêu cầu trả");
  await expect.poll(() => queries.at(-1)?.has("Overdue")).toBe(false);
  expect(queries.at(-1)?.has("Disputed")).toBe(false);
});
