import { test, expect, type Page } from "@playwright/test";

async function openHandoverHarness(page: Page) {
  await page.goto("/test-handover");
  await expect(page.locator('[data-testid="test-handover-harness"][data-hydrated="true"]')).toBeVisible();
}

const ORDER_A = {
  subOrderId: "11111111-1111-4111-8111-111111111111",
  subOrderCode: "ORD-SUB-A",
  orderCode: "ORD-A",
  status: "AWAITING_HANDOVER",
  currency: "VND",
  totalRentalAmount: 7_500_000,
  totalDepositAmount: 5_000_000,
  totalAmount: 12_500_000,
  itemCount: 1,
  paidAt: "2026-11-20T08:00:00Z",
  createdAt: "2026-11-20T07:00:00Z",
  orderVersion: 1,
  delivery: {
    method: "Pickup",
    recipientName: "Chủ Thuê Đơn A",
    recipientPhone: "0901111111",
    address: null,
    note: null,
  },
  items: [
    {
      rentalItemId: "22222222-2222-4222-8222-222222222221",
      equipmentListingId: "33333333-3333-4333-8333-333333333331",
      name: "Máy ủi Komatsu A",
      status: "AWAITING_HANDOVER",
      quantity: 1,
      startDate: "2026-11-20T00:00:00Z",
      endDate: "2026-11-25T00:00:00Z",
      rentalDays: 5,
      dailyRate: 1_500_000,
      depositPerUnit: 5_000_000,
      rentalAmount: 7_500_000,
      depositAmount: 5_000_000,
      supplierConfirmationDeadline: null,
      supplierDecisionAt: "2026-11-20T07:30:00Z",
      pickupLocation: "Kho A",
      units: [
        {
          assignmentId: "44444444-4444-4444-8444-444444444441",
          assetId: "55555555-5555-4555-8555-555555555551",
          status: "ASSIGNED",
          returnCondition: null,
        },
      ],
      handover: null,
      reviewStatus: "NONE",
    },
  ],
};

const ORDER_B = {
  subOrderId: "11111111-1111-4111-8111-111111111112",
  subOrderCode: "ORD-SUB-B",
  orderCode: "ORD-B",
  status: "AWAITING_HANDOVER",
  currency: "VND",
  totalRentalAmount: 4_500_000,
  totalDepositAmount: 3_000_000,
  totalAmount: 7_500_000,
  itemCount: 1,
  paidAt: "2026-11-20T09:00:00Z",
  createdAt: "2026-11-20T08:00:00Z",
  orderVersion: 1,
  delivery: {
    method: "Pickup",
    recipientName: "Chủ Thuê Đơn B",
    recipientPhone: "0902222222",
    address: null,
    note: null,
  },
  items: [
    {
      rentalItemId: "22222222-2222-4222-8222-222222222222",
      equipmentListingId: "33333333-3333-4333-8333-333333333332",
      name: "Máy xúc Hitachi B",
      status: "AWAITING_HANDOVER",
      quantity: 1,
      startDate: "2026-11-21T00:00:00Z",
      endDate: "2026-11-24T00:00:00Z",
      rentalDays: 3,
      dailyRate: 1_500_000,
      depositPerUnit: 3_000_000,
      rentalAmount: 4_500_000,
      depositAmount: 3_000_000,
      supplierConfirmationDeadline: null,
      supplierDecisionAt: "2026-11-20T08:30:00Z",
      pickupLocation: "Kho B",
      units: [
        {
          assignmentId: "44444444-4444-4444-8444-444444444442",
          assetId: "55555555-5555-4555-8555-555555555552",
          status: "ASSIGNED",
          returnCondition: null,
        },
      ],
      handover: null,
      reviewStatus: "NONE",
    },
  ],
};

test.describe("Supplier Handover Lifecycle via Real Caller Components (Section 4.C)", () => {
  test.beforeEach(async ({ page }) => {
    // Current user
    await page.route("**/api/v1/auth/users/me", (route) =>
      route.fulfill({
        status: 200,
        json: {
          id: "supplier-user-1",
          email: "supplier@example.com",
          fullName: "Nha Cung Cap X",
          phoneNumber: "0903333444",
          isProfileCompleted: true,
          roles: ["Supplier", "Owner"],
        },
      }),
    );

    // Supplier sub-orders list and details
    await page.route("**/api/v1/rental/supplier/sub-orders**", (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname;
      if (path.endsWith(ORDER_A.subOrderId)) {
        return route.fulfill({ status: 200, json: ORDER_A });
      }
      if (path.endsWith(ORDER_B.subOrderId)) {
        return route.fulfill({ status: 200, json: ORDER_B });
      }
      return route.fulfill({
        status: 200,
        json: {
          items: [
            {
              subOrderId: ORDER_A.subOrderId,
              subOrderCode: ORDER_A.subOrderCode,
              orderCode: ORDER_A.orderCode,
              status: ORDER_A.status,
              currency: ORDER_A.currency,
              totalRentalAmount: ORDER_A.totalRentalAmount,
              totalDepositAmount: ORDER_A.totalDepositAmount,
              totalAmount: ORDER_A.totalAmount,
              itemCount: ORDER_A.itemCount,
              paidAt: ORDER_A.paidAt,
              createdAt: ORDER_A.createdAt,
            },
            {
              subOrderId: ORDER_B.subOrderId,
              subOrderCode: ORDER_B.subOrderCode,
              orderCode: ORDER_B.orderCode,
              status: ORDER_B.status,
              currency: ORDER_B.currency,
              totalRentalAmount: ORDER_B.totalRentalAmount,
              totalDepositAmount: ORDER_B.totalDepositAmount,
              totalAmount: ORDER_B.totalAmount,
              itemCount: ORDER_B.itemCount,
              paidAt: ORDER_B.paidAt,
              createdAt: ORDER_B.createdAt,
            },
          ],
          page: 1,
          pageSize: 20,
          totalCount: 2,
          totalPages: 1,
        },
      });
    });

    // Media upload mock
    await page.route("**/api/v1/media/uploads", (route) =>
      route.fulfill({
        status: 200,
        json: [
          {
            index: 0,
            media: {
              mediaId: "med-proof-1",
              contentType: "image/jpeg",
              previewUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
              sizeBytes: 1024,
              status: "READY",
            },
          },
        ],
      }),
    );
  });

  test("Overview keeps order information above a vertical payment and supplier payout breakdown", async ({ page }, testInfo) => {
    await page.route(`**/api/v1/rental/supplier/sub-orders/${ORDER_A.subOrderId}`, (route) =>
      route.fulfill({ json: {
        ...ORDER_A,
        totalRentalAmount: 20_000,
        totalDepositAmount: 20_000,
        totalAmount: 40_000,
        items: [{
          ...ORDER_A.items[0],
          name: "Máy Xúc ABC",
          quantity: 2,
          startDate: "2026-11-20",
          endDate: "2026-11-21",
          rentalDays: 2,
          dailyRate: 5_000,
          rentalAmount: 20_000,
          depositPerUnit: 10_000,
          depositAmount: 20_000,
          units: [...ORDER_A.items[0].units, ORDER_B.items[0].units[0]],
        }],
      } }),
    );
    await page.setViewportSize({ width: 1440, height: 1000 });
    await openHandoverHarness(page);
    await page.getByRole("button", { name: `Xem chi tiết đơn ${ORDER_A.subOrderCode}` }).click();
    const drawer = page.getByRole("dialog", { name: "Chi tiết đơn thuê của tổ chức" });
    await expect(drawer.getByRole("heading", { name: "Thiết bị thuê", exact: true })).toHaveCount(0);
    const financial = drawer.getByRole("region", { name: "Chi tiết thanh toán & thực nhận" });
    await expect(drawer.getByRole("heading", { name: "Máy Xúc ABC", exact: true })).toHaveCount(1);
    await expect(financial).toContainText("20/11/26 – 21/11/26 · 2 ngày");
    await expect(financial.getByText("Giá thuê 1 máy / ngày", { exact: true }).locator("..")).toContainText(/5\.000\s*VND/);
    await expect(financial.getByText("Tiền thuê 2 máy trong 2 ngày", { exact: true }).locator("..")).toContainText(/20\.000\s*VND/);
    await expect(financial.getByText(/5\.000\s*VND × 2 máy × 2 ngày = 20\.000\s*VND/)).toBeVisible();
    const customerPayment = financial.locator("dl").filter({ has: page.getByText("Tổng tiền khách thanh toán", { exact: true }) });
    for (const label of ["Tổng tiền thuê", "Tổng tiền cọc"]) {
      await expect(customerPayment.getByText(label, { exact: true }).locator("..")).toContainText(/20\.000\s*VND/);
    }
    await expect(customerPayment.getByText("Tổng tiền khách thanh toán").locator("..")).toContainText(/40\.000\s*VND/);
    const payout = financial.getByText("Nhà cung cấp thực nhận dự kiến", { exact: true }).locator("..");
    await expect(payout).toContainText(/18\.000\s*VND/);
    await expect(financial.getByText("Phí nền tảng (10%)", { exact: true }).locator("..")).toContainText(/2\.000\s*VND/);
    await expect(financial.getByText("Tiền cọc được hệ thống tạm giữ, không cộng vào thực nhận.")).toBeVisible();
    const delivery = drawer.getByRole("heading", { name: "Thông tin giao nhận & công trình" });
    expect((await delivery.boundingBox())!.y).toBeLessThan((await financial.boundingBox())!.y);
    await page.screenshot({ path: testInfo.outputPath("order-overview-desktop.png") });
    await financial.screenshot({ path: testInfo.outputPath("order-financial-desktop.png") });

    await page.setViewportSize({ width: 320, height: 568 });
    await financial.getByRole("heading", { name: "Máy Xúc ABC" }).scrollIntoViewIfNeeded();
    await expect(financial.getByRole("heading", { name: "Máy Xúc ABC" })).toBeInViewport();
    expect(await drawer.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(320);
    const unitRate = financial.getByText("Giá thuê 1 máy / ngày", { exact: true });
    const lineTotal = financial.getByText("Tiền thuê 2 máy trong 2 ngày", { exact: true });
    expect((await unitRate.boundingBox())!.y).toBeLessThan((await lineTotal.boundingBox())!.y);
    await payout.scrollIntoViewIfNeeded();
    await expect(payout).toBeInViewport();
    expect(await drawer.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(320);
    await page.screenshot({ path: testInfo.outputPath("order-financial-mobile.png") });
  });

  test("Unstarted handover, returns and settlement share an empty state without equipment cards", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 700 });
    await openHandoverHarness(page);
    await page.getByRole("button", { name: `Xem chi tiết đơn ${ORDER_A.subOrderCode}` }).click();
    const drawer = page.getByRole("dialog", { name: "Chi tiết đơn thuê của tổ chức" });
    for (const [tab, title] of [
      [/Thiết bị & Bàn giao/, "Đang chờ bạn bàn giao"],
      [/Yêu cầu trả & Thu hồi/, "Chưa có yêu cầu trả máy"],
      [/Quyết toán & Cọc/, "Chưa có quyết toán"],
    ] as const) {
      await drawer.getByRole("tab", { name: tab }).click();
      await expect(drawer.getByRole("heading", { name: title, exact: true })).toBeVisible();
      await expect(drawer.locator('[data-slot="empty"]')).toHaveCount(1);
      await expect(drawer.getByRole("article")).toHaveCount(0);
      await expect(drawer.getByText(ORDER_A.items[0].name, { exact: true })).toHaveCount(0);
      await expect(drawer.getByText(/Toàn bộ thiết bị hoàn trả bình thường|So sánh ảnh trước–sau|Giá thuê\/ngày\/máy/)).toHaveCount(0);
      await expect(drawer.getByRole("button", { name: "Bàn giao", exact: true })).toBeVisible();
      expect(await drawer.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(390);
    }
    await page.screenshot({ path: testInfo.outputPath("settlement-empty-mobile.png") });
  });

  test("Workflow tabs show actual handover photos, return requests and settlement without repeating untouched items", async ({ page }, testInfo) => {
    const mediaId = "66666666-6666-4666-8666-666666666661";
    const returnedMediaId = "66666666-6666-4666-8666-666666666662";
    const returnedItem = {
      ...ORDER_B.items[0],
      status: "IN_RENTAL",
      handover: {
        actualHandoverAt: "2026-11-21T07:00:00Z",
        actualRecipientName: "Người nhận thực tế",
        note: "Đã kiểm tra máy khi bàn giao",
      },
      units: [{
        ...ORDER_B.items[0].units[0],
        status: "HANDED_OVER",
        handoverCondition: "NORMAL",
        handoverNote: "Ảnh của đúng máy đã bàn giao",
        handoverMediaIds: [mediaId],
      }],
    };
    let detail: Record<string, unknown> = { ...ORDER_A, items: [ORDER_A.items[0], {
      ...returnedItem,
      quantity: 2,
      units: [
        { ...ORDER_B.items[0].units[0], assignmentId: "44444444-4444-4444-8444-444444444449" },
        ...returnedItem.units,
      ],
    }] };
    await page.route(`**/api/v1/rental/supplier/sub-orders/${ORDER_A.subOrderId}`, (route) => route.fulfill({ json: detail }));
    await page.route("**/api/v1/rental/items/*/evidence/access", (route) => route.fulfill({
      json: route.request().postDataJSON().mediaIds.map((id: string) => ({
        mediaId: id,
        url: id === mediaId ? "https://evidence.test/handover.png" : "https://evidence.test/returned.png",
        expiresAtUtc: new Date(Date.now() + 60_000).toISOString(),
      })),
    }));
    await page.route("https://evidence.test/**", (route) => route.fulfill({
      contentType: "image/png",
      body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jV1sAAAAASUVORK5CYII=", "base64"),
    }));
    await openHandoverHarness(page);
    await page.getByRole("button", { name: `Xem chi tiết đơn ${ORDER_A.subOrderCode}` }).click();
    const drawer = page.getByRole("dialog", { name: "Chi tiết đơn thuê của tổ chức" });
    await drawer.getByRole("tab", { name: /Thiết bị & Bàn giao/ }).click();
    await expect(drawer.getByRole("article")).toHaveCount(1);
    await expect(drawer.getByRole("heading", { name: /Máy #2/ })).toBeVisible();
    await expect(drawer.getByRole("heading", { name: /Máy #1/ })).toHaveCount(0);
    await expect(drawer.getByText("Người nhận thực tế", { exact: true })).toBeVisible();
    await expect(drawer.getByText("Ảnh của đúng máy đã bàn giao", { exact: true })).toBeVisible();
    await expect(drawer.getByAltText("Ảnh chụp hiện trạng lúc bàn giao máy 1", { exact: true })).toHaveAttribute("src", "https://evidence.test/handover.png");
    await expect(drawer.getByText(/Giá thuê\/ngày\/máy|Tiền thuê dòng|So sánh ảnh trước–sau/)).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("handover-record-desktop.png") });

    const returnRequest = {
      returnRequestId: "77777777-7777-4777-8777-777777777771",
      status: "PENDING_SUPPLIER_CONFIRMATION",
      actualReturnAt: "2026-11-24T07:00:00Z",
      submittedAt: "2026-11-24T07:05:00Z",
      confirmationDeadlineAt: "2026-11-25T07:05:00Z",
      note: "Khách yêu cầu nhận lại máy",
      units: [{
        rentalUnitAssignmentId: returnedItem.units[0].assignmentId,
        status: "PENDING_SUPPLIER_CONFIRMATION",
        mediaIds: [returnedMediaId],
      }],
    };
    await page.route(`**/supplier/sub-orders/${ORDER_A.subOrderId}/items/${returnedItem.rentalItemId}/units/${returnedItem.units[0].assignmentId}`, (route) => route.fulfill({ json: {
      rentalItemId: returnedItem.rentalItemId,
      equipmentListingId: returnedItem.equipmentListingId,
      name: returnedItem.name,
      unit: returnedItem.units[0],
      renterReturnEvidence: [
        { ...returnRequest, mediaIds: [returnedMediaId] },
        { ...returnRequest, returnRequestId: "77777777-7777-4777-8777-777777777772", note: "Yêu cầu trả lần trước", mediaIds: [mediaId] },
      ],
    } }));
    detail = { ...ORDER_A, items: [ORDER_A.items[0], { ...returnedItem, returnRequests: [returnRequest] }] };
    await drawer.getByRole("button", { name: "Tải lại", exact: true }).click();
    await drawer.getByRole("tab", { name: /Yêu cầu trả & Thu hồi/ }).click();
    await expect(drawer.locator("dl").getByText(/Khách yêu cầu nhận lại máy/)).toBeVisible();
    await expect(drawer.getByText(/Khách yêu cầu nhận lại máy/)).toHaveCount(1);
    await expect(drawer.locator("details").getByText(/Khách yêu cầu nhận lại máy|Yêu cầu trả lần trước|14:00:00/)).toHaveCount(0);
    const collect = drawer.locator('[data-slot="sheet-footer"]').getByRole("button", { name: "Thu hồi máy", exact: true });
    await expect(collect).toBeInViewport();
    await expect(drawer.getByRole("button", { name: "Thu hồi máy", exact: true })).toHaveCount(1);
    await expect(drawer.locator("details")).toHaveAttribute("open", "");
    await expect(drawer.getByAltText("Ảnh lúc bàn giao 1", { exact: true })).toHaveCount(1);
    await expect(drawer.getByAltText("Ảnh người thuê gửi trả 1", { exact: true })).toHaveCount(1);
    await expect(drawer.getByAltText("Ảnh người thuê gửi trả 1", { exact: true })).toHaveAttribute("src", "https://evidence.test/returned.png");
    await expect(drawer.getByText(/Ảnh máy khách chụp khi khai báo trả/)).toHaveCount(0);
    await expect(drawer.getByText(ORDER_A.items[0].name, { exact: true })).toHaveCount(0);
    await expect(drawer.getByRole("heading", { name: "Chưa có yêu cầu trả máy", exact: true })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("returns-comparison-desktop.png") });
    await page.setViewportSize({ width: 320, height: 568 });
    await expect(collect).toBeInViewport();
    expect(await drawer.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(320);
    await collect.click();
    const returnDialog = page.getByRole("dialog", { name: "Ghi nhận thu hồi thiết bị" });
    await expect(returnDialog.getByText(returnedItem.name, { exact: true })).toBeVisible();
    const returnHeading = returnDialog.getByRole("heading", { name: "Ghi nhận thu hồi thiết bị", exact: true });
    const confirmReturn = returnDialog.locator('[data-slot="sheet-footer"]').getByRole("button", { name: "Xác nhận thu hồi máy", exact: true });
    const returnBody = returnDialog.locator("form").locator("..");
    for (const viewport of [{ width: 1280, height: 720 }, { width: 320, height: 568 }]) {
      await page.setViewportSize(viewport);
      await expect.poll(async () => {
        const bounds = await returnDialog.boundingBox();
        return { width: bounds?.width, x: bounds?.x };
      }).toEqual({ width: Math.min(viewport.width, 768), x: viewport.width - Math.min(viewport.width, 768) });
      await expect(returnHeading).toBeInViewport({ ratio: 1 });
      await expect(confirmReturn).toBeInViewport({ ratio: 1 });
      await expect.poll(() => returnDialog.evaluate((element) => getComputedStyle(element).overflowY)).toBe("clip");
      await returnBody.evaluate((element) => { element.scrollTop = element.scrollHeight; });
      expect(await returnDialog.evaluate((element) => element.scrollTop)).toBe(0);
      await expect(returnHeading).toBeInViewport({ ratio: 1 });
      await expect(confirmReturn).toBeInViewport({ ratio: 1 });
      expect(await returnDialog.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      await page.screenshot({ path: testInfo.outputPath(`return-drawer-${viewport.width}.png`) });
    }
    await returnDialog.getByRole("button", { name: "Hủy", exact: true }).click();
    let recordedReturn: unknown;
    await page.route(`**/api/v1/rental/items/${returnedItem.rentalItemId}/returns`, (route) => {
      recordedReturn = route.request().postDataJSON();
      return route.fulfill({ json: { returnRecordId: returnRequest.returnRequestId, submittedAt: new Date().toISOString(), remainingUnits: 0, status: "PENDING_SETTLEMENT", deductionDeadline: null } });
    });
    await collect.click();
    await confirmReturn.click();
    await expect(returnDialog).toHaveCount(0);
    expect(recordedReturn).toEqual(expect.objectContaining({
      units: [{ rentalUnitAssignmentId: returnedItem.units[0].assignmentId, condition: "NORMAL", description: null, mediaIds: [] }],
    }));
    await page.setViewportSize({ width: 1280, height: 720 });

    const settlement = { returnsCompletedAt: "2026-11-24T08:00:00Z", finalDeductionAmount: 0, depositRefundAmount: 3_000_000 };
    detail = { ...ORDER_A, items: [ORDER_A.items[0], {
      ...returnedItem,
      status: "PENDING_SETTLEMENT",
      units: [{ ...returnedItem.units[0], status: "RETURNED_NORMAL", returnCondition: "NORMAL" }],
      settlement,
    }] };
    await drawer.getByRole("button", { name: "Tải lại", exact: true }).click();
    await drawer.getByRole("tab", { name: /Quyết toán & Cọc/ }).click();
    await expect(collect).toHaveCount(0);
    await expect(drawer.getByRole("article")).toHaveCount(1);
    await expect(drawer.getByText("Toàn bộ thiết bị hoàn trả bình thường", { exact: true })).toBeVisible();
    await expect(drawer.getByRole("heading", { name: "Chưa có quyết toán", exact: true })).toHaveCount(0);
    await expect(drawer.getByText(ORDER_A.items[0].name, { exact: true })).toHaveCount(0);

    detail = { ...ORDER_A, items: [{
      ...returnedItem,
      status: "PENDING_SETTLEMENT",
      units: [{ ...returnedItem.units[0], status: "RETURNED_DAMAGED", returnCondition: "DAMAGED" }],
      settlement: { ...settlement, deductionDeadline: new Date(Date.now() + 86_400_000).toISOString() },
    }] };
    await drawer.getByRole("button", { name: "Tải lại", exact: true }).click();
    await expect(drawer.getByRole("button", { name: "Đề nghị khấu trừ", exact: true })).toBeVisible();
    await expect(drawer.getByText("Toàn bộ thiết bị hoàn trả bình thường", { exact: true })).toHaveCount(0);
  });

  test("Handover scrolls only the form and keeps its header and actions visible", async ({ page }) => {
    const firstItem = ORDER_A.items[0];
    await page.route(`**/api/v1/rental/supplier/sub-orders/${ORDER_A.subOrderId}`, (route) =>
      route.fulfill({
        json: {
          ...ORDER_A,
          items: [{
            ...firstItem,
            quantity: 2,
            units: [...firstItem.units, ORDER_B.items[0].units[0]],
          }],
        },
      }),
    );
    await page.setViewportSize({ width: 700, height: 710 });
    await openHandoverHarness(page);
    await page.getByRole("button", { name: `Bàn giao đơn ${ORDER_A.subOrderCode}` }).click();

    const drawer = page.getByRole("dialog", { name: "Bàn giao thiết bị" });
    const heading = drawer.getByRole("heading", { name: "Bàn giao thiết bị" });
    const confirm = drawer.getByRole("button", { name: /^Xác nhận bàn giao/ });
    const body = drawer.locator("#handover-form").locator("..");

    for (const viewport of [{ width: 700, height: 710 }, { width: 390, height: 568 }]) {
      await page.setViewportSize(viewport);
      await expect.poll(() => drawer.evaluate((element) => getComputedStyle(element).overflowY)).toBe("clip");
      await body.evaluate((element) => { element.scrollTop = 0; });
      await expect.poll(() => body.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeGreaterThan(0);
      await expect(heading).toBeInViewport({ ratio: 1 });
      await expect(confirm).toBeInViewport({ ratio: 1 });

      await body.hover();
      await page.mouse.wheel(0, 1200);
      await expect.poll(() => body.evaluate((element) =>
        element.scrollHeight - element.clientHeight - element.scrollTop,
      )).toBeLessThanOrEqual(1);
      expect(await drawer.evaluate((element) => element.scrollTop)).toBe(0);
      await expect(drawer.getByText("Máy #2", { exact: true })).toBeInViewport({ ratio: 1 });
      await expect(heading).toBeInViewport({ ratio: 1 });
      await expect(confirm).toBeInViewport({ ratio: 1 });
    }
  });

  test("Đường từ bảng đơn: Mở A, nhập người nhận thay & ảnh; đóng rồi mở B cách ly dữ liệu; đóng mở lại A bắt đầu phiên mới", async ({ page }) => {
    await openHandoverHarness(page);

    // 1. Open Handover directly from table row A
    const handoverBtnA = page.locator(`button[aria-label="Bàn giao đơn ${ORDER_A.subOrderCode}"]`);
    await expect(handoverBtnA).toBeVisible();
    await handoverBtnA.click();

    // Drawer opens for A
    await expect(page.getByText(`Đơn con: ${ORDER_A.subOrderCode}`)).toBeVisible();
    await expect(page.getByText("Chủ Thuê Đơn A")).toBeVisible();

    // Check "Người khác nhận máy"
    const subCheckA = page.locator("#substitute-recipient-checkbox");
    await subCheckA.check();
    await expect(subCheckA).toBeChecked();

    // Fill substitute recipient
    await page.locator("#substitute-recipient-name").fill("Tran Van Nhan Thay A");
    await page.locator("#substitute-recipient-phone").fill("0988776655");

    // Upload proof photo for unit A
    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.setInputFiles({
      name: "proof-a.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("fake-proof-content"),
    });
    await expect(page.locator('button[aria-label="Xóa ảnh 1"]')).toBeVisible();

    // Close A
    await page.getByRole("button", { name: "Đóng" }).click();
    await expect(page.getByText(`Đơn con: ${ORDER_A.subOrderCode}`)).not.toBeVisible();

    // 2. Open Handover directly from table row B
    const handoverBtnB = page.locator(`button[aria-label="Bàn giao đơn ${ORDER_B.subOrderCode}"]`);
    await expect(handoverBtnB).toBeVisible();
    await handoverBtnB.click();

    // Verify B uses B's snapshot and is clean
    await expect(page.getByText(`Đơn con: ${ORDER_B.subOrderCode}`)).toBeVisible();
    await expect(page.getByText("Chủ Thuê Đơn B")).toBeVisible();
    const subCheckB = page.locator("#substitute-recipient-checkbox");
    await expect(subCheckB).not.toBeChecked();
    await expect(page.locator("#substitute-recipient-name")).not.toBeVisible();
    await expect(page.locator('button[aria-label="Xóa ảnh 1"]')).not.toBeVisible();

    // Close B
    await page.getByRole("button", { name: "Đóng" }).click();

    // 3. Re-open A -> starts fresh session
    await handoverBtnA.click();
    await expect(page.getByText(`Đơn con: ${ORDER_A.subOrderCode}`)).toBeVisible();
    await expect(page.locator("#substitute-recipient-checkbox")).not.toBeChecked();
    await expect(page.locator("#substitute-recipient-name")).not.toBeVisible();
    await expect(page.locator('button[aria-label="Xóa ảnh 1"]')).not.toBeVisible();
  });

  test("Đường từ chi tiết đơn: Mở chi tiết A -> mở bàn giao -> bỏ chọn người nhận thay gửi người nhận mặc định", async ({ page }) => {
    let capturedPayload: { actualRecipientName?: string | null; actualRecipientPhone?: string | null } | null = null;
    let listRequests = 0;
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.endsWith("/rental/supplier/sub-orders")) {
        listRequests += 1;
      }
    });
    await page.route(`**/api/v1/rental/items/${ORDER_A.items[0].rentalItemId}/handover`, async (route) => {
      capturedPayload = route.request().postDataJSON();
      return route.fulfill({
        status: 200,
        json: {
          handoverRecordId: "handover-rec-1",
          handoverAt: "2026-11-20T08:00:00Z",
          status: "AWAITING_ACKNOWLEDGEMENT",
          actualRecipientName: capturedPayload?.actualRecipientName,
          actualRecipientPhone: capturedPayload?.actualRecipientPhone,
        },
      });
    });

    await openHandoverHarness(page);

    // Click "Chi tiết" on row A
    const detailBtnA = page.locator(`button[aria-label="Xem chi tiết đơn ${ORDER_A.subOrderCode}"]`);
    await detailBtnA.click();
    expect(listRequests).toBe(1);

    // Detail drawer opens, click "Bàn giao"
    const handoverInDetail = page.getByRole("button", { name: "Bàn giao", exact: true });
    await expect(handoverInDetail).toBeVisible();
    await handoverInDetail.click();

    await expect(page.getByText(`Đơn con: ${ORDER_A.subOrderCode}`)).toBeVisible();

    // Check "Người khác nhận máy", enter data, then uncheck it
    const subCheck = page.locator("#substitute-recipient-checkbox");
    await subCheck.check();
    await page.locator("#substitute-recipient-name").fill("Người Tạm Bị Hủy");
    await page.locator("#substitute-recipient-phone").fill("0999888777");

    // Uncheck
    await subCheck.uncheck();
    await expect(page.getByText("Người nhận: Chủ Thuê Đơn A")).toBeVisible();

    // Upload required photo
    await page.locator('input[type="file"]').first().setInputFiles({
      name: "proof.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("fake-proof"),
    });
    await expect(page.locator('button[aria-label="Xóa ảnh 1"]')).toBeVisible();

    // Submit handover
    await page.getByRole("button", { name: /^Xác nhận bàn giao/ }).click();

    await expect.poll(() => capturedPayload).not.toBeNull();
    // Verify payload reverted to default recipient!
    expect(((capturedPayload as unknown) as { actualRecipientName?: string | null })?.actualRecipientName).toBe("Chủ Thuê Đơn A");
    expect(((capturedPayload as unknown) as { actualRecipientPhone?: string | null })?.actualRecipientPhone).toBe("0901111111");
    await expect.poll(() => listRequests).toBe(2);
  });

  test("Refresh cùng đơn khi đang chỉnh sửa không mất dữ liệu", async ({ page }) => {
    await openHandoverHarness(page);

    // Open Handover for A
    await page.locator(`button[aria-label="Bàn giao đơn ${ORDER_A.subOrderCode}"]`).click();

    // Fill form data
    await page.locator("#substitute-recipient-checkbox").check();
    await page.locator("#substitute-recipient-name").fill("Tran Van Draft Keep");
    await page.locator("#substitute-recipient-phone").fill("0977665544");
    await page.locator("#handover-note").fill("Ghi chu kiem tra tai cong truong");

    // Refresh page (F5)
    await page.reload();
    await expect(page.locator('[data-testid="test-handover-harness"][data-hydrated="true"]')).toBeVisible();

    // Reopen handover for A
    await page.locator(`button[aria-label="Bàn giao đơn ${ORDER_A.subOrderCode}"]`).click();

    // Verify form state was restored from draft in sessionStorage!
    await expect(page.locator("#substitute-recipient-checkbox")).toBeChecked();
    await expect(page.locator("#substitute-recipient-name")).toHaveValue("Tran Van Draft Keep");
    await expect(page.locator("#substitute-recipient-phone")).toHaveValue("0977665544");
    await expect(page.locator("#handover-note")).toHaveValue("Ghi chu kiem tra tai cong truong");
  });

  test("Submit lỗi giữ nguyên dữ liệu trong phiên", async ({ page }) => {
    await page.route(`**/api/v1/rental/items/${ORDER_A.items[0].rentalItemId}/handover`, (route) =>
      route.fulfill({
        status: 500,
        json: { message: "Lỗi kết nối máy chủ khi ghi nhận bàn giao." },
      }),
    );

    await openHandoverHarness(page);
    await page.locator(`button[aria-label="Bàn giao đơn ${ORDER_A.subOrderCode}"]`).click();

    await page.locator("#substitute-recipient-checkbox").check();
    await page.locator("#substitute-recipient-name").fill("Nguyen Van FailedSubmit");
    await page.locator("#substitute-recipient-phone").fill("0988223344");

    await page.locator('input[type="file"]').first().setInputFiles({
      name: "proof.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("fake-proof"),
    });
    await expect(page.locator('button[aria-label="Xóa ảnh 1"]')).toBeVisible();

    await page.getByRole("button", { name: /^Xác nhận bàn giao/ }).click();

    // Toast error shown
    await expect(page.getByText("Lỗi kết nối máy chủ khi ghi nhận bàn giao.")).toBeVisible();

    // Drawer stays open and form data is preserved
    await expect(page.locator("#substitute-recipient-name")).toHaveValue("Nguyen Van FailedSubmit");
    await expect(page.locator("#substitute-recipient-phone")).toHaveValue("0988223344");
    await expect(page.locator('button[aria-label="Xóa ảnh 1"]')).toBeVisible();
  });

  test("Trong lúc submit, thao tác đóng hoặc gửi lại bị chặn theo hành vi đã thiết kế", async ({ page }) => {
    let resolveSubmitGate = () => {};
    const submitGate = new Promise<void>((res) => {
      resolveSubmitGate = res;
    });

    await page.route(`**/api/v1/rental/items/${ORDER_A.items[0].rentalItemId}/handover`, async (route) => {
      await submitGate;
      return route.fulfill({
        status: 200,
        json: {
          handoverRecordId: "handover-rec-1",
          handoverAt: "2026-11-20T08:00:00Z",
          status: "AWAITING_ACKNOWLEDGEMENT",
        },
      });
    });

    await openHandoverHarness(page);
    await page.locator(`button[aria-label="Bàn giao đơn ${ORDER_A.subOrderCode}"]`).click();

    await page.locator('input[type="file"]').first().setInputFiles({
      name: "proof.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("fake-proof"),
    });
    await expect(page.locator('button[aria-label="Xóa ảnh 1"]')).toBeVisible();

    const submitBtn = page.getByRole("button", { name: /^Xác nhận bàn giao/ });
    const cancelBtn = page.getByRole("button", { name: "Đóng" });

    await submitBtn.click();

    // While submitting, submit button shows loading spinner and is disabled
    await expect(page.getByText("Đang gửi...")).toBeVisible();
    await expect(cancelBtn).toBeDisabled();

    // Resolve gate
    resolveSubmitGate();
    await expect(page.getByText("Đã gửi bàn giao thiết bị thành công!")).toBeVisible();
  });
});
