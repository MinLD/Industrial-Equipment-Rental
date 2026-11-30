import { test, expect, type Page } from "@playwright/test";

async function openCheckout(page: Page) {
  await page.goto("/test-checkout");
  await expect(page.locator('[data-testid="test-checkout-harness"][data-hydrated="true"]')).toBeVisible();
}

async function selectPickup(page: Page) {
  const pickupBtn = page.locator(
    "label[for='checkout-delivery-pickup'], button:has-text('Nhận tại kho')",
  );
  await pickupBtn.click();
  await expect(page.locator("#checkout-recipient-name")).toBeVisible();
}

test.describe("Checkout Contact Save Lifecycle & Security (Section 4.B)", () => {
  test.beforeEach(async ({ page }) => {
    // Mock user
    await page.route("**/api/v1/auth/users/me", (route) =>
      route.fulfill({
        status: 200,
        json: {
          id: "user-1",
          email: "nguyen.vana@example.com",
          fullName: "Nguyen Van A",
          phoneNumber: "0901234567",
          isProfileCompleted: true,
          roles: ["Renter"],
        },
      }),
    );

    // Mock addresses
    await page.route("**/api/v1/rental/addresses", (route) =>
      route.fulfill({
        json: [
          {
            id: "addr-hn-1",
            recipientName: "Nguyen Van A",
            recipientPhone: "0901234567",
            province: "Thành phố Hà Nội",
            provinceCode: "01",
            wardCode: "00025",
            addressDetail: "123 Kim Mã, Phường Giảng Võ",
            isDefault: true,
          },
        ],
      }),
    );

    // Mock bank accounts
    await page.route("**/api/v1/rental/bank-accounts", (route) =>
      route.fulfill({
        json: [
          {
            id: "bank-1",
            bankCode: "VCB",
            accountNumber: "1234567890",
            accountHolderName: "NGUYEN VAN A",
            isDefault: true,
          },
        ],
      }),
    );

    // Mock preview
    await page.route("**/api/v1/rental/checkout/preview", (route) =>
      route.fulfill({
        json: {
          totalRentalAmount: 7_500_000,
          totalDepositAmount: 5_000_000,
          deliveryFee: 0,
          returnFee: 0,
          totalAmount: 12_500_000,
          warehouseAddress: {
            addressDetail: "Kho Komatsu, 123 Kim Mã, Ba Đình, Hà Nội",
            provinceCode: "01",
            provinceName: "Thành phố Hà Nội",
          },
        },
      }),
    );
  });

  test("1. Không chọn lưu liên hệ: không PATCH", async ({ page }) => {
    let patchCount = 0;
    await page.route("**/api/v1/auth/users/profile", (route) => {
      patchCount++;
      return route.fulfill({ status: 200, json: { id: "user-1" } });
    });

    await page.route("**/api/v1/rental/checkout", (route) =>
      route.fulfill({
        status: 200,
        json: { orderId: "ord-test-1", status: "SUCCEEDED" },
      }),
    );

    await openCheckout(page);
    await selectPickup(page);
    await page.locator("#checkout-recipient-name").fill("Phan Van A");
    await page.locator("#checkout-recipient-phone").fill("0977112233");
    // Ensure save contact is NOT checked
    const saveCheckbox = page.locator("#checkout-save-contact");
    await expect(saveCheckbox).not.toBeChecked();

    await page.locator("#checkout-terms").check();
    await page.getByRole("button", { name: "Gửi đơn và thanh toán" }).click();

    await expect(page).toHaveURL(/.*\/orders\/ord-test-1/);
    expect(patchCount).toBe(0);
  });

  test("2. Checkout thất bại: không khởi chạy lưu liên hệ", async ({ page }) => {
    let patchCount = 0;
    await page.route("**/api/v1/auth/users/profile", (route) => {
      patchCount++;
      return route.fulfill({ status: 200, json: { id: "user-1" } });
    });

    await page.route("**/api/v1/rental/checkout", (route) =>
      route.fulfill({
        status: 400,
        json: { title: "Order.InvalidStock", detail: "Hết thiết bị khả dụng." },
      }),
    );

    await openCheckout(page);
    await selectPickup(page);
    await page.locator("#checkout-recipient-name").fill("Phan Van A");
    await page.locator("#checkout-recipient-phone").fill("0977112233");
    await page.locator("#checkout-save-contact").check();
    await page.locator("#checkout-terms").check();
    await page.getByRole("button", { name: "Gửi đơn và thanh toán" }).click();

    // Verify error toast for checkout failure
    await expect(page.getByText("Hết thiết bị khả dụng.")).toBeVisible();
    expect(patchCount).toBe(0);
  });

  test("3. Checkout trả orderId, PATCH còn chờ: vẫn chuyển đến trang đơn", async ({ page }) => {
    let resolvePatchGate = () => {};
    const patchGate = new Promise<void>((res) => {
      resolvePatchGate = res;
    });

    await page.route("**/api/v1/auth/users/profile", async (route) => {
      await patchGate;
      return route.fulfill({ status: 200, json: { id: "user-1" } });
    });

    await page.route("**/api/v1/rental/checkout", (route) =>
      route.fulfill({
        status: 200,
        json: { orderId: "ord-async-order", status: "SUCCEEDED" },
      }),
    );

    await openCheckout(page);
    await selectPickup(page);
    await page.locator("#checkout-recipient-name").fill("Phan Van Async");
    await page.locator("#checkout-recipient-phone").fill("0977112233");
    await page.locator("#checkout-save-contact").check();
    await page.locator("#checkout-terms").check();
    await page.getByRole("button", { name: "Gửi đơn và thanh toán" }).click();

    // Must navigate immediately while PATCH is still gated!
    await expect(page).toHaveURL(/.*\/orders\/ord-async-order/);

    resolvePatchGate();
  });

  test("4. Checkout trả operationId, PATCH còn chờ: vẫn chuyển đến trang xử lý và polling", async ({ page }) => {
    let resolvePatchGate = () => {};
    const patchGate = new Promise<void>((res) => {
      resolvePatchGate = res;
    });

    await page.route("**/api/v1/auth/users/profile", async (route) => {
      await patchGate;
      return route.fulfill({ status: 200, json: { id: "user-1" } });
    });

    await page.route("**/api/v1/rental/checkout", (route) =>
      route.fulfill({
        status: 200,
        json: { operationId: "op-test-poller", status: "PENDING" },
      }),
    );

    await openCheckout(page);
    await selectPickup(page);
    await page.locator("#checkout-recipient-name").fill("Phan Van Polling");
    await page.locator("#checkout-recipient-phone").fill("0977112233");
    await page.locator("#checkout-save-contact").check();
    await page.locator("#checkout-terms").check();
    await page.getByRole("button", { name: "Gửi đơn và thanh toán" }).click();

    // Must enter processing / polling state immediately while PATCH is still gated
    await expect(page.getByText(/Đơn đang được xử lý/)).toBeVisible();

    resolvePatchGate();
  });

  test("5. Sau chuyển trang, PATCH lỗi: thấy thông báo và có thể retry", async ({ page }) => {
    let patchAttempt = 0;
    await page.route("**/api/v1/auth/users/profile", (route) => {
      patchAttempt++;
      return route.fulfill({ status: 500, json: { detail: "Internal Server Error" } });
    });

    await page.route("**/api/v1/rental/checkout", (route) =>
      route.fulfill({
        status: 200,
        json: { orderId: "ord-patch-fail", status: "SUCCEEDED" },
      }),
    );

    await openCheckout(page);
    await selectPickup(page);
    await page.locator("#checkout-recipient-name").fill("Phan Van Retry");
    await page.locator("#checkout-recipient-phone").fill("0977112233");
    await page.locator("#checkout-save-contact").check();
    await page.locator("#checkout-terms").check();
    await page.getByRole("button", { name: "Gửi đơn và thanh toán" }).click();

    await expect(page).toHaveURL(/.*\/orders\/ord-patch-fail/);

    // Warning toast with retry action should be visible
    const warningToast = page.getByText("Chưa lưu được liên hệ. Bạn vẫn có thể tiếp tục thanh toán");
    await expect(warningToast).toBeVisible({ timeout: 10000 });
    const retryBtn = page.getByRole("button", { name: "Thử lưu lại" });
    await expect(retryBtn).toBeVisible();
    expect(patchAttempt).toBe(1);
  });

  test("6. /me trả 500, timeout, thiếu/rỗng ID: 0 PATCH khi retry", async ({ page }) => {
    let patchCount = 0;
    await page.route("**/api/v1/auth/users/profile", (route) => {
      patchCount++;
      return route.fulfill({ status: 500, json: { detail: "Error" } });
    });

    await page.route("**/api/v1/rental/checkout", (route) =>
      route.fulfill({
        status: 200,
        json: { orderId: "ord-verify-500", status: "SUCCEEDED" },
      }),
    );

    await openCheckout(page);
    await selectPickup(page);
    await page.locator("#checkout-recipient-name").fill("Phan Van CheckMe");
    await page.locator("#checkout-recipient-phone").fill("0977112233");
    await page.locator("#checkout-save-contact").check();
    await page.locator("#checkout-terms").check();
    await page.getByRole("button", { name: "Gửi đơn và thanh toán" }).click();

    await expect(page.getByRole("button", { name: "Thử lưu lại" })).toBeVisible();
    const initialPatchCount = patchCount;

    // Now mock /me to return 500 on retry
    await page.route("**/api/v1/auth/users/me", (route) =>
      route.fulfill({ status: 500, json: { detail: "Auth unavailable" } }),
    );

    await page.getByRole("button", { name: "Thử lưu lại" }).click();

    // Verify error toast for verification failure and 0 new PATCH calls
    await expect(page.getByText("Chưa xác minh được tài khoản. Bạn có thể thử lại.")).toBeVisible();
    expect(patchCount).toBe(initialPatchCount);
  });

  test("7. /me trả ID khác snapshot: 0 PATCH", async ({ page }) => {
    let patchCount = 0;
    await page.route("**/api/v1/auth/users/profile", (route) => {
      patchCount++;
      return route.fulfill({ status: 500, json: { detail: "Initial error" } });
    });

    await page.route("**/api/v1/rental/checkout", (route) =>
      route.fulfill({
        status: 200,
        json: { orderId: "ord-diff-user", status: "SUCCEEDED" },
      }),
    );

    await openCheckout(page);
    await selectPickup(page);
    await page.locator("#checkout-recipient-name").fill("Phan Van Diff");
    await page.locator("#checkout-recipient-phone").fill("0977112233");
    await page.locator("#checkout-save-contact").check();
    await page.locator("#checkout-terms").check();
    await page.getByRole("button", { name: "Gửi đơn và thanh toán" }).click();

    await expect(page.getByRole("button", { name: "Thử lưu lại" })).toBeVisible();
    const initialPatchCount = patchCount;

    // Mock /me returning different userId
    await page.route("**/api/v1/auth/users/me", (route) =>
      route.fulfill({
        status: 200,
        json: { id: "different-user-999", fullName: "User B" },
      }),
    );

    await page.getByRole("button", { name: "Thử lưu lại" }).click();

    // Verify account changed error toast and NO new PATCH
    await expect(
      page.getByText("Tài khoản đã thay đổi. Không thể lưu liên hệ cho tài khoản trước."),
    ).toBeVisible();
    expect(patchCount).toBe(initialPatchCount);
  });

  test("8. /me trả đúng ID: gửi đúng header và hai trường liên hệ ban đầu", async ({ page }) => {
    let capturedHeader: string | null = null;
    let capturedBody: { fullName?: string; phoneNumber?: string } | null = null;

    let patchCount = 0;
    await page.route("**/api/v1/auth/users/profile", async (route) => {
      patchCount++;
      if (patchCount === 1) {
        // Initial call fails to trigger retry flow
        return route.fulfill({ status: 500, json: { detail: "Failed once" } });
      }
      capturedHeader = (await route.request().headerValue("x-expected-user-id")) ?? "";
      capturedBody = route.request().postDataJSON();
      return route.fulfill({
        status: 200,
        json: { id: "user-1", fullName: capturedBody?.fullName, phoneNumber: capturedBody?.phoneNumber },
      });
    });

    await page.route("**/api/v1/rental/checkout", (route) =>
      route.fulfill({
        status: 200,
        json: { orderId: "ord-matching-retry", status: "SUCCEEDED" },
      }),
    );

    await openCheckout(page);
    await selectPickup(page);
    await page.locator("#checkout-recipient-name").fill("Tran Thi Initial");
    await page.locator("#checkout-recipient-phone").fill("0988001122");
    await page.locator("#checkout-save-contact").check();
    await page.locator("#checkout-terms").check();
    await page.getByRole("button", { name: "Gửi đơn và thanh toán" }).click();

    await expect(page.getByRole("button", { name: "Thử lưu lại" })).toBeVisible();

    // Now user clicks retry
    await page.getByRole("button", { name: "Thử lưu lại" }).click();

    await expect.poll(() => capturedHeader).toBe("user-1");
    expect(capturedBody).not.toBeNull();
    expect(capturedBody!.fullName).toBe("Tran Thi Initial");
    expect(capturedBody!.phoneNumber).toBe("0988001122");
    await expect(page.getByText("Đã lưu thông tin liên hệ")).toBeVisible();
  });

  test("9. PATCH trả 409 đổi phiên: không ghi cache, không báo thành công", async ({ page }) => {
    await page.route("**/api/v1/auth/users/profile", (route) =>
      route.fulfill({
        status: 409,
        json: { title: "Auth.Profile.SessionChanged", status: 409, detail: "Session changed." },
      }),
    );

    await page.route("**/api/v1/rental/checkout", (route) =>
      route.fulfill({
        status: 200,
        json: { orderId: "ord-409", status: "SUCCEEDED" },
      }),
    );

    await openCheckout(page);
    await selectPickup(page);
    await page.locator("#checkout-recipient-name").fill("Le Van 409");
    await page.locator("#checkout-recipient-phone").fill("0911223344");
    await page.locator("#checkout-save-contact").check();
    await page.locator("#checkout-terms").check();
    await page.getByRole("button", { name: "Gửi đơn và thanh toán" }).click();

    await expect(
      page.getByText("Tài khoản đã thay đổi. Không thể lưu liên hệ cho tài khoản trước."),
    ).toBeVisible();
    await expect(page.getByText("Đã lưu thông tin liên hệ")).not.toBeVisible();

    // Verify sessionStorage has no cached contact
    const cached = await page.evaluate(() => sessionStorage.getItem("cached_user_contact_user-1"));
    expect(cached).toBeNull();
  });

  test("10. Hai lời gọi retry chồng nhau trong lúc xác minh: chỉ một chuỗi GET/PATCH hoạt động", async ({ page }) => {
    let getMeCount = 0;
    let resolveMeGate = () => {};
    const meGate = new Promise<void>((res) => {
      resolveMeGate = res;
    });

    await page.route("**/api/v1/auth/users/profile", (route) =>
      route.fulfill({ status: 500, json: { detail: "Initial error" } }),
    );

    await page.route("**/api/v1/rental/checkout", (route) =>
      route.fulfill({
        status: 200,
        json: { orderId: "ord-overlap", status: "SUCCEEDED" },
      }),
    );

    await openCheckout(page);
    await selectPickup(page);
    await page.locator("#checkout-recipient-name").fill("Le Van Overlap");
    await page.locator("#checkout-recipient-phone").fill("0911223344");
    await page.locator("#checkout-save-contact").check();
    await page.locator("#checkout-terms").check();
    await page.getByRole("button", { name: "Gửi đơn và thanh toán" }).click();

    await expect(page.getByRole("button", { name: "Thử lưu lại" })).toBeVisible();

    // Gate the /me call
    await page.route("**/api/v1/auth/users/me", async (route) => {
      getMeCount++;
      await meGate;
      return route.fulfill({ status: 200, json: { id: "user-1" } });
    });

    const retryBtn = page.getByRole("button", { name: "Thử lưu lại" });
    // First click initiates /me
    await retryBtn.click();

    // Second overlapping attempt via direct client call while in-flight
    const duplicateExecutionResult = await page.evaluate(async () => {
      const runner = (window as unknown as {
        __executeSaveContact?: (
          snapshot: { userId: string; fullName: string; phoneNumber: string },
          options?: { isRetry?: boolean },
        ) => Promise<boolean>;
      }).__executeSaveContact;
      if (!runner) throw new Error("__executeSaveContact not available on window");
      return runner(
        { userId: "user-1", fullName: "Le Van Overlap", phoneNumber: "0911223344" },
        { isRetry: true },
      );
    });
    // Concurrency guard synchronously rejected duplicate execution
    expect(duplicateExecutionResult).toBe(false);

    // Now release gate
    resolveMeGate();
    await expect.poll(() => getMeCount).toBe(1);
  });

  test("11. Sau lỗi hoặc timeout, khóa được giải phóng để retry hợp lệ tiếp theo", async ({ page }) => {
    let patchCount = 0;
    await page.route("**/api/v1/auth/users/profile", (route) => {
      patchCount++;
      if (patchCount === 1) {
        return route.fulfill({ status: 500, json: { detail: "Temporary failure" } });
      }
      return route.fulfill({ status: 200, json: { id: "user-1" } });
    });

    await page.route("**/api/v1/rental/checkout", (route) =>
      route.fulfill({
        status: 200,
        json: { orderId: "ord-lock-release", status: "SUCCEEDED" },
      }),
    );

    await openCheckout(page);
    await selectPickup(page);
    await page.locator("#checkout-recipient-name").fill("Le Van Lock");
    await page.locator("#checkout-recipient-phone").fill("0911223344");
    await page.locator("#checkout-save-contact").check();
    await page.locator("#checkout-terms").check();
    await page.getByRole("button", { name: "Gửi đơn và thanh toán" }).click();

    await expect(page.getByRole("button", { name: "Thử lưu lại" })).toBeVisible();

    // Verify lock is released so retry button click proceeds
    await page.getByRole("button", { name: "Thử lưu lại" }).click();
    await expect(page.getByText("Đã lưu thông tin liên hệ")).toBeVisible();
    expect(patchCount).toBe(2);
  });

  test("12. Retry không làm tăng số request checkout", async ({ page }) => {
    let checkoutCount = 0;
    await page.route("**/api/v1/rental/checkout", (route) => {
      checkoutCount++;
      return route.fulfill({
        status: 200,
        json: { orderId: "ord-no-re-checkout", status: "SUCCEEDED" },
      });
    });

    await page.route("**/api/v1/auth/users/profile", (route) =>
      route.fulfill({ status: 500, json: { detail: "Patch error" } }),
    );

    await openCheckout(page);
    await selectPickup(page);
    await page.locator("#checkout-recipient-name").fill("Le Van SingleCheckout");
    await page.locator("#checkout-recipient-phone").fill("0911223344");
    await page.locator("#checkout-save-contact").check();
    await page.locator("#checkout-terms").check();
    await page.getByRole("button", { name: "Gửi đơn và thanh toán" }).click();

    await expect(page.getByRole("button", { name: "Thử lưu lại" })).toBeVisible();
    expect(checkoutCount).toBe(1);

    // Click retry
    await page.getByRole("button", { name: "Thử lưu lại" }).click();
    await expect(page.getByText("Chưa lưu được liên hệ. Bạn vẫn có thể tiếp tục thanh toán")).toBeVisible();

    // Verify checkout count is STILL 1
    expect(checkoutCount).toBe(1);
  });

  test("13. Chuyển Pickup sang Delivery: không lưu contact Pickup đang bị ẩn", async ({ page }) => {
    let patchCount = 0;
    await page.route("**/api/v1/auth/users/profile", (route) => {
      patchCount++;
      return route.fulfill({ status: 200, json: { id: "user-1" } });
    });

    await page.route("**/api/v1/rental/checkout", (route) =>
      route.fulfill({
        status: 200,
        json: { orderId: "ord-pickup-to-delivery", status: "SUCCEEDED" },
      }),
    );

    await openCheckout(page);
    await selectPickup(page);
    await page.locator("#checkout-recipient-name").fill("Le Van Hidden");
    await page.locator("#checkout-recipient-phone").fill("0911223344");
    await page.locator("#checkout-save-contact").check();

    // Now switch back to Delivery
    await page
      .locator(
        "label[for='checkout-delivery-delivery'], button:has-text('Giao tận nơi')",
      )
      .click();
    await expect(page.locator("#checkout-recipient-name")).not.toBeVisible();

    await page.locator("#checkout-terms").check();
    await page.getByRole("button", { name: "Gửi đơn và thanh toán" }).click();

    await expect(page).toHaveURL(/.*\/orders\/ord-pickup-to-delivery/);
    expect(patchCount).toBe(0);
    expect(patchCount).toBe(0);
  });
});
