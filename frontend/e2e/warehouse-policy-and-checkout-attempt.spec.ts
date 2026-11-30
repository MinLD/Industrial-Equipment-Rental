import { test, expect } from "@playwright/test";

test.describe("Warehouse Delivery Policy and Closed Days on Real Account Layout", () => {
  const viewports = [
    { name: "mobile-320", width: 320, height: 640 },
    { name: "tablet-768", width: 768, height: 1024 },
    { name: "desktop-1024", width: 1024, height: 768 },
    { name: "desktop-1440", width: 1440, height: 900 },
  ];

  for (const vp of viewports) {
    test(`Separate delivery policy tab supports mouse and keyboard on ${vp.name}`, async ({
      page,
      context,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      const mockJwt =
        "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiJvd25lci0xIiwicm9sZXMiOlsib3duIiwiU3VwcGxpZXIiLCJPd25lciJdLCJleHAiOjE4OTM0NTYwMDB9.signature";

      // Add auth and fixture cookies for real layout rendering
      await context.addCookies([
        { name: "e2e_fixture", value: "warehouse", domain: "127.0.0.1", path: "/" },
        { name: "refreshToken", value: mockJwt, domain: "127.0.0.1", path: "/" },
        { name: "accessToken", value: mockJwt, domain: "127.0.0.1", path: "/" },
      ]);

      // Route delivery policy endpoint
      await page.route("**/api/v1/inventory/warehouse/me/delivery-policy", (route) => {
        if (route.request().method() === "GET") {
          return route.fulfill({
            json: {
              supplierId: "owner-1",
              isPickupEnabled: true,
              operatingHours: {
                openTime: "08:00",
                closeTime: "18:00",
                closedDays: [0], // Sunday initially closed
              },
              deliveryZones: [],
            },
          });
        }
        return route.fulfill({ json: { success: true } });
      });

      // Visit actual page route
      await page.goto("/own/account?section=warehouse");
      await page.waitForLoadState("networkidle");

      const scrollContainer = page.locator('[data-testid="own-account-scroll-container"]');
      await expect(scrollContainer).toBeVisible();

      const policyForm = page.locator('[data-testid="warehouse-delivery-policy-form"]');
      await expect(page.getByRole("link", { name: "Địa chỉ kho hàng", exact: true })).toHaveAttribute("aria-current", "page");
      await expect(policyForm).toHaveCount(0);
      await expect(page.getByLabel("Địa chỉ chi tiết", { exact: false })).toBeVisible();
      await page.getByRole("link", { name: "Chính sách giao nhận", exact: true }).click();
      await expect(page).toHaveURL(/section=delivery-policy/);
      await expect(page.getByRole("link", { name: "Chính sách giao nhận", exact: true })).toHaveAttribute("aria-current", "page");
      await expect(page.getByLabel("Địa chỉ chi tiết", { exact: false })).toHaveCount(0);
      await expect(policyForm).toBeVisible();

      // Locate Sunday and Monday day buttons
      const sundayBtn = page.getByRole("checkbox", { name: /Chủ nhật/ });
      const mondayBtn = page.getByRole("checkbox", { name: /Thứ hai/ });

      await expect(sundayBtn).toBeVisible();
      await expect(mondayBtn).toBeVisible();

      // Verify Sunday is initially closed
      await expect(sundayBtn).toHaveAttribute("aria-checked", "true");
      await expect(sundayBtn).toContainText("(Nghỉ)");
      await expect(mondayBtn).toHaveAttribute("aria-checked", "false");

      // Scroll container down to view the day buttons
      await sundayBtn.scrollIntoViewIfNeeded();
      const initialScrollTop = await scrollContainer.evaluate((el) => el.scrollTop);
      const initialWindowY = await page.evaluate(() => window.scrollY || document.documentElement.scrollTop);

      // 1. Mouse click toggle: click Sunday to unselect
      await sundayBtn.click();
      await expect(sundayBtn).toHaveAttribute("aria-checked", "false");
      await expect(sundayBtn).not.toContainText("(Nghỉ)");

      // Check both scroll container and document window did not jump to 0
      const afterClickScrollTop = await scrollContainer.evaluate((el) => el.scrollTop);
      const afterClickWindowY = await page.evaluate(() => window.scrollY || document.documentElement.scrollTop);
      expect(Math.abs(afterClickScrollTop - initialScrollTop)).toBeLessThan(50);
      expect(Math.abs(afterClickWindowY - initialWindowY)).toBeLessThan(50);

      // 2. Keyboard toggle: Tab/focus Monday, press Space to toggle on
      await mondayBtn.focus();
      await expect(mondayBtn).toBeFocused();
      await page.keyboard.press("Space");

      await expect(mondayBtn).toHaveAttribute("aria-checked", "true");
      await expect(mondayBtn).toContainText("(Nghỉ)");

      const afterKeyScrollTop = await scrollContainer.evaluate((el) => el.scrollTop);
      expect(Math.abs(afterKeyScrollTop - initialScrollTop)).toBeLessThan(50);

      // 3. Keyboard toggle with Enter: press Enter on Monday to toggle off
      await page.keyboard.press("Enter");
      await expect(mondayBtn).toHaveAttribute("aria-checked", "false");
      await expect(mondayBtn).not.toContainText("(Nghỉ)");

      // 4. Verify all fields and actions below remain accessible and unclipped
      const openTimeInput = page.getByLabel(/Giờ mở cửa/);
      const closeTimeInput = page.getByLabel(/Giờ đóng cửa/);
      const saveBtn = page.getByRole("button", { name: /Lưu chính sách giao nhận/ });

      await expect(openTimeInput).toBeVisible();
      await expect(closeTimeInput).toBeVisible();
      await expect(saveBtn).toBeVisible();

      await saveBtn.scrollIntoViewIfNeeded();
      await expect(saveBtn).toBeEnabled();
      await saveBtn.click();
      await expect(page.getByText("Đã cập nhật chính sách giao nhận thành công.")).toBeVisible();
      await expect(policyForm).toBeVisible();

      // A direct link or reload keeps the policy tab selected.
      await page.reload();
      await expect(policyForm).toBeVisible();
      await expect(page.getByRole("link", { name: "Chính sách giao nhận", exact: true })).toHaveAttribute("aria-current", "page");
      await page.getByRole("link", { name: "Địa chỉ kho hàng", exact: true }).click();
      await expect(page).toHaveURL(/section=warehouse/);
      await expect(policyForm).toHaveCount(0);
    });
  }
});
