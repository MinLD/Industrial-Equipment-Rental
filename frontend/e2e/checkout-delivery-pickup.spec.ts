import { test, expect } from "@playwright/test";

test.describe("Checkout Delivery and Pickup flows", () => {
  test.beforeEach(async ({ page }) => {
    // Mock current user
    await page.route("**/api/v1/auth/users/me", (route) =>
      route.fulfill({
        json: {
          id: "user-1",
          email: "nguyen.vana@example.com",
          fullName: "Nguyen Van A",
          phoneNumber: "0901234567",
          isProfileCompleted: false,
          roles: ["Renter"],
        },
      }),
    );

    // Mock addresses endpoint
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
          {
            id: "addr-dn-2",
            recipientName: "Nguyen Van A",
            recipientPhone: "0901234567",
            province: "Thành phố Đà Nẵng",
            provinceCode: "48",
            wardCode: "20198",
            addressDetail: "456 Trần Phú, Quận Hải Châu",
            isDefault: false,
          },
        ],
      }),
    );

    // Mock bank accounts endpoint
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
  });

  test("Scenario 2: Pickup requires recipient name and phone without requiring delivery address", async ({ page }) => {
    let capturedCheckoutPayload: {
      deliveryMethod?: string;
      expectedTotalAmount?: number;
      addressId?: string;
      delivery?: {
        recipientName?: string;
        recipientPhone?: string;
      };
    } | null = null;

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

    await page.route("**/api/v1/rental/checkout", async (route) => {
      capturedCheckoutPayload = route.request().postDataJSON();
      return route.fulfill({
        status: 200,
        json: {
          orderId: "order-pickup-123",
          status: "SUCCEEDED",
          readyForPayment: true,
          supplierConfirmationDeadline: "2026-11-21T10:00:00Z",
        },
      });
    });

    await page.goto("/test-checkout");
    await expect(page.locator('[data-testid="test-checkout-harness"]')).toBeVisible();

    // Switch to Pickup using the delivery method radio group.
    await expect(page.getByText("Cần hoàn thiện hồ sơ người thuê", { exact: true })).toHaveCount(0);
    const pickupOptionBtn = page.getByRole("radio", { name: /^Nhận tại kho/ });
    await pickupOptionBtn.click();

    // Clear recipient name & phone
    const nameInput = page.locator("#checkout-recipient-name");
    const phoneInput = page.locator("#checkout-recipient-phone");

    await nameInput.fill("");
    await phoneInput.fill("");

    // Accept terms
    await page.locator("#checkout-terms").check();

    // Click submit
    const submitBtn = page.getByRole("button", { name: "Gửi đơn và thanh toán" });
    await submitBtn.click();

    // Verify validation errors appear for recipient contact without address error
    await expect(page.getByText("Vui lòng nhập họ và tên người đến nhận máy.")).toBeVisible();
    await expect(page.getByText("Vui lòng nhập số điện thoại người đến nhận máy.")).toBeVisible();
    await expect(nameInput).toBeFocused();

    // Now fill valid recipient info
    await nameInput.fill("Trần Văn Bảo");
    await phoneInput.fill("0987654321");

    // Submit again
    await submitBtn.click();

    // Verify checkout payload: includes recipient contact, deliveryMethod is Pickup, and NO addressId
    await expect.poll(() => capturedCheckoutPayload).not.toBeNull();
    expect(capturedCheckoutPayload!.deliveryMethod).toBe("Pickup");
    expect(capturedCheckoutPayload!.delivery?.recipientName).toBe("Trần Văn Bảo");
    expect(capturedCheckoutPayload!.delivery?.recipientPhone).toBe("0987654321");
    expect(capturedCheckoutPayload!.addressId).toBeUndefined();
  });

  test("Delivery to another province is free and submits the quoted total", async ({ page }) => {
    let capturedCheckoutPayload: {
      deliveryMethod?: string;
      expectedTotalAmount?: number;
      addressId?: string;
      delivery?: {
        recipientName?: string;
        recipientPhone?: string;
      };
    } | null = null;

    await page.route("**/api/v1/rental/checkout/preview", (route) =>
      route.fulfill({
        json: {
          totalRentalAmount: 7_500_000,
          totalDepositAmount: 5_000_000,
          deliveryFee: 0,
          returnFee: 0,
          totalAmount: 12_500_000,
        },
      }),
    );

    await page.route("**/api/v1/rental/checkout", async (route) => {
      capturedCheckoutPayload = route.request().postDataJSON();
      return route.fulfill({
        status: 200,
        json: {
          orderId: "order-delivery-456",
          status: "SUCCEEDED",
          readyForPayment: true,
          supplierConfirmationDeadline: "2026-11-21T10:00:00Z",
        },
      });
    });

    await page.goto("/test-checkout");
    await expect(page.locator('[data-testid="test-checkout-harness"]')).toBeVisible();

    await page.locator("#checkout-address-addr-dn-2").click();

    // Verify price breakdown items
    await expect(page.locator("dd:has-text('7.500.000')").first()).toBeVisible();
    await expect(page.locator("dd:has-text('5.000.000')").first()).toBeVisible();
    await expect(page.getByText("Nhà cung cấp giao miễn phí đến địa chỉ bạn chọn.")).toBeVisible();
    await expect(page.locator("dd:has-text('12.500.000')").first()).toBeVisible();

    // Accept terms
    await page.locator("#checkout-terms").check();

    // Submit order
    const submitBtn = page.getByRole("button", { name: "Gửi đơn và thanh toán" });
    await expect(submitBtn).toBeEnabled();
    await submitBtn.click();

    // Verify submitted payload
    await expect.poll(() => capturedCheckoutPayload).not.toBeNull();
    expect(capturedCheckoutPayload!.deliveryMethod).toBe("Delivery");
    expect(capturedCheckoutPayload!.expectedTotalAmount).toBe(12_500_000);
    expect(capturedCheckoutPayload!.addressId).toBe("addr-dn-2");
  });

  test("Scenario 4: Save contact checkbox at pickup saves contact independently without blocking checkout", async ({ page }) => {
    let capturedAuthProfilePayload: { fullName?: string; phoneNumber?: string } | null = null;
    let capturedCheckoutPayload: unknown = null;

    await page.route("**/api/v1/auth/users/profile", async (route) => {
      capturedAuthProfilePayload = route.request().postDataJSON();
      return route.fulfill({
        status: 200,
        json: {
          id: "user-1",
          fullName: capturedAuthProfilePayload?.fullName,
          phoneNumber: capturedAuthProfilePayload?.phoneNumber,
          isProfileCompleted: false,
        },
      });
    });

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

    await page.route("**/api/v1/rental/checkout", async (route) => {
      capturedCheckoutPayload = route.request().postDataJSON();
      return route.fulfill({
        status: 200,
        json: {
          orderId: "order-pickup-save-contact",
          status: "SUCCEEDED",
          readyForPayment: true,
          supplierConfirmationDeadline: "2026-11-21T10:00:00Z",
        },
      });
    });

    await page.goto("/test-checkout");
    await expect(page.locator('[data-testid="test-checkout-harness"]')).toBeVisible();

    // Switch to Pickup
    const pickupOptionBtn = page.locator(
      "label[for='checkout-delivery-pickup'], button:has-text('Nhận tại kho')",
    );
    await pickupOptionBtn.click();

    // Fill new contact info
    const nameInput = page.locator("#checkout-recipient-name");
    const phoneInput = page.locator("#checkout-recipient-phone");
    await nameInput.fill("Phan Van Moi");
    await phoneInput.fill("0977889900");

    // Check save contact option
    const saveContactCheckbox = page.locator("#checkout-save-contact");
    await expect(saveContactCheckbox).toBeVisible();
    await expect(saveContactCheckbox).not.toBeChecked();
    await saveContactCheckbox.check();
    await expect(saveContactCheckbox).toBeChecked();

    // Accept terms
    await page.locator("#checkout-terms").check();

    // Submit order
    const submitBtn = page.getByRole("button", { name: "Gửi đơn và thanh toán" });
    await submitBtn.click();

    // Verify checkout succeeds
    await expect.poll(() => capturedCheckoutPayload).not.toBeNull();

    // Verify auth PATCH was called with ONLY fullName and phoneNumber (no CCCD/DoB)
    await expect.poll(() => capturedAuthProfilePayload).not.toBeNull();
    expect(capturedAuthProfilePayload!.fullName).toBe("Phan Van Moi");
    expect(capturedAuthProfilePayload!.phoneNumber).toBe("0977889900");
    expect("citizenId" in capturedAuthProfilePayload!).toBe(false);
    expect("dateOfBirth" in capturedAuthProfilePayload!).toBe(false);
  });

  test("profile warning comes from the preview error response and clears after a successful quote", async ({ page }) => {
    const message = "Bạn cần hoàn thiện hồ sơ trước khi gửi đơn hàng.";
    let rejectPreview = true;
    let previewRequests = 0;
    await page.route("**/api/v1/rental/checkout/preview", (route) => {
      previewRequests++;
      return rejectPreview
        ? route.fulfill({ status: 403, json: { title: "Checkout.ProfileIncomplete", detail: message } })
        : route.fulfill({ json: {
            totalRentalAmount: 7_500_000,
            totalDepositAmount: 5_000_000,
            deliveryFee: 0,
            returnFee: 0,
            totalAmount: 12_500_000,
          } });
    });

    await page.goto("/test-checkout");
    await expect(page.getByText(message, { exact: true })).toBeVisible();
    expect(previewRequests).toBeGreaterThan(0);

    rejectPreview = false;
    await page.getByRole("radio", { name: "Chọn địa chỉ của Nguyen Van A", exact: true }).nth(1).click();
    await expect(page.locator("dd:has-text('12.500.000')").first()).toBeVisible();
    await expect(page.getByText(message, { exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Gửi đơn và thanh toán" })).toBeEnabled();
  });

  test("authenticated users with incomplete profiles can add equipment to cart and rent immediately", async ({ page }) => {
    const listingId = "0194eb8f-1111-7000-8000-000000000001";
    await page.route(`**/public/equipment-listings/${listingId}/availability/check`, (route) => route.fulfill({
      json: { ...route.request().postDataJSON(), listingId, availableQuantity: 5, isAvailable: true },
    }));
    let addedToCart = false;
    await page.route("**/api/v1/rental/cart/items", (route) => {
      addedToCart = true;
      return route.fulfill({ json: { cartItemId: "cart-item-1" } });
    });
    await page.route("**/api/v1/rental/cart", (route) => route.fulfill({ json: { items: [] } }));

    await page.goto("/test-checkout?view=product");
    await expect(page.getByRole("button", { name: "Thêm vào giỏ", exact: true })).toBeEnabled();
    await page.getByRole("button", { name: "Thêm vào giỏ", exact: true }).click();
    const preview = page.getByRole("dialog", { name: "Thông tin thuê dự kiến" });
    await expect(preview).toBeVisible();
    await preview.getByRole("button", { name: "Thêm vào giỏ hàng", exact: true }).click();
    await expect.poll(() => addedToCart).toBe(true);
    await expect(preview).not.toBeVisible();
    await page.route("**/checkout?listingId=**", (route) => route.fulfill({ contentType: "text/html", body: "<p>Checkout</p>" }));
    await page.getByRole("button", { name: "Thuê ngay", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/checkout\\?listingId=${listingId}`));
  });

  test("guests still need to log in before renting", async ({ page }) => {
    const listingId = "0194eb8f-1111-7000-8000-000000000001";
    await page.route(`**/public/equipment-listings/${listingId}/availability/check`, (route) => route.fulfill({
      json: { ...route.request().postDataJSON(), listingId, availableQuantity: 5, isAvailable: true },
    }));
    await page.goto("/test-checkout?view=product&guest=true");
    const rent = page.getByRole("button", { name: "Thuê ngay", exact: true });
    await expect(rent).toBeEnabled();
    await rent.click();
    await expect(page.getByRole("link", { name: "Đăng nhập", exact: true })).toBeVisible();
    await expect(page.getByText("Đăng nhập để tiếp tục thuê thiết bị", { exact: true })).toBeVisible();
  });

  test("organization registration requires a completed profile and resumes when the flag becomes true", async ({ page }) => {
    await page.goto("/test-checkout?view=partner");
    await expect(page.getByRole("heading", { name: "Hoàn thiện hồ sơ trước khi đăng ký tổ chức" })).toBeVisible();
    await expect(page.getByLabel("Tên doanh nghiệp", { exact: false })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Hoàn thiện hồ sơ", exact: true })).toHaveAttribute("href", "/account?returnTo=%2Fpartner");

    await page.goto("/test-checkout?view=partner&complete=true");
    await expect(page.getByRole("heading", { name: "Hoàn thiện hồ sơ trước khi đăng ký tổ chức" })).toHaveCount(0);
    await expect(page.getByLabel("Tên doanh nghiệp", { exact: false })).toBeVisible();
  });
});
