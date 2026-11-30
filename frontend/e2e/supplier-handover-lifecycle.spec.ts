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
