import { expect, test, type Page } from "@playwright/test";
import { LOCALE_COOKIE_NAME } from "../src/i18n/locales";

test.use({ hasTouch: true, isMobile: true });

async function noPageOverflow(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
}

async function dialogFits(page: Page) {
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const bounds = await dialog.boundingBox();
  const viewport = page.viewportSize()!;
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.y).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height + 1);
  await noPageOverflow(page);
  return dialog;
}

for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
  test(`catalog and populated cart keep readable content at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/test-responsive?view=catalog");
    await expect(page.getByRole("article")).toHaveCount(6);
    await noPageOverflow(page);
    const price = page.locator("article span.font-bold.text-primary").first();
    await expect(price).toBeVisible();
    expect(await price.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);

    await page.goto("/test-responsive?view=cart");
    const row = page.locator("article").first();
    const name = row.getByRole("link", { name: "Máy phát điện công trình Honda công suất lớn chuyên dụng", exact: true });
    await expect(name).toBeVisible();
    // A locally clipped grid can pass the document overflow check while hiding its title.
    expect((await name.boundingBox())!.width).toBeGreaterThan(100);
    for (const date of await row.locator('input[type="date"]').all()) {
      const box = await date.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    }
    await noPageOverflow(page);
  });
}

for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
  test(`dashboard table and drawer stay usable at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/test-responsive?view=table");
    const detail = page.getByRole("button", { name: "Chi tiết", exact: true }).first();
    await expect(detail).toBeVisible();
    const tableScroll = page.locator('[data-slot="data-table-scroll"]');
    expect(await tableScroll.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await tableScroll.evaluate((el) => { el.scrollLeft = el.scrollWidth; });
    await detail.scrollIntoViewIfNeeded();
    await expect(detail).toBeInViewport();
    await detail.click();
    const dialog = await dialogFits(page);
    const lastInput = dialog.getByRole("textbox", { name: "Ghi chú 10", exact: true });
    await lastInput.scrollIntoViewIfNeeded();
    await lastInput.fill("Ghi chú trên điện thoại");
    await expect(lastInput).toBeInViewport();
    const save = dialog.getByRole("button", { name: "Lưu ghi chú" });
    await expect(save).toBeInViewport();
    await save.click();
    await expect(dialog).toHaveCount(0);
    const next = page.getByRole("button", { name: "Trang sau", exact: true });
    await next.scrollIntoViewIfNeeded();
    await expect(next).toBeInViewport();
    await noPageOverflow(page);

    if (viewport.width < 768) {
      await page.getByRole("button", { name: "Toggle Sidebar" }).click();
      const sidebar = await dialogFits(page);
      await sidebar.getByRole("link", { name: "Thống kê", exact: true }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page).toHaveURL(/view=dates/);
      await noPageOverflow(page);
    }
  });
}

for (const viewport of [{ width: 320, height: 568 }, { width: 667, height: 375 }]) {
  test(`checkout forms scroll to actions at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.route("**/api/backend/api/v1/rental/checkout/preview", (route) => route.fulfill({ json: {
      totalRentalAmount: 7_500_000, totalDepositAmount: 5_000_000, deliveryFee: 0, returnFee: 0,
      totalAmount: 12_500_000, currency: "VND", deliveryMethod: "Delivery", returnMethod: "Pickup", lines: [],
    } }));
    await page.goto("/test-checkout");
    for (const name of ["Thêm địa chỉ", "Thêm tài khoản"]) {
      await page.getByRole("button", { name, exact: true }).click();
      const dialog = await dialogFits(page);
      const cancel = dialog.getByRole("button", { name: "Hủy", exact: true });
      await cancel.scrollIntoViewIfNeeded();
      await expect(cancel).toBeInViewport();
      await cancel.click();
      await expect(dialog).toHaveCount(0);
    }
  });
}

test("public header fits 320px and mobile overlays release focus and scroll on resize", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/search");
  const header = page.locator("header").first();
  const menuButton = page.getByRole("button", { name: "Mở menu", exact: true });
  await expect(menuButton).toBeVisible();
  expect((await header.boundingBox())!.height).toBeLessThanOrEqual(128);
  await noPageOverflow(page);
  await menuButton.click();
  const menu = await dialogFits(page);
  await expect(menu.getByRole("navigation", { name: "Điều hướng di động" }).getByRole("link", { name: "Trang chủ", exact: true })).toBeVisible();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    expect(await menu.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(menuButton).toBeFocused();
  await menuButton.click();
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");

  await page.setViewportSize({ width: 390, height: 568 });
  await page.getByRole("button", { name: "Bộ lọc", exact: true }).click();
  await dialogFits(page);
  await page.setViewportSize({ width: 768, height: 768 });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");
});

test("a directly opened account tab stays visible when the menu becomes horizontal", async ({ page, context }) => {
  const jwt = "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiJvd25lci0xIiwicm9sZXMiOlsib3duIiwiU3VwcGxpZXIiLCJPd25lciJdLCJleHAiOjE4OTM0NTYwMDB9.signature";
  await context.addCookies(["accessToken", "refreshToken", "e2e_fixture"].map((name) => ({
    name, value: name === "e2e_fixture" ? "warehouse" : jwt, domain: "127.0.0.1", path: "/",
  })));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/own/account?section=delivery-policy");
  const current = page.getByRole("link", { name: "Chính sách giao nhận", exact: true });
  await expect(current).toHaveAttribute("aria-current", "page");
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(current).toBeInViewport();
  await noPageOverflow(page);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test("English mobile cards and date filters fit a narrow screen", async ({ page, context }) => {
  await context.addCookies([{ name: LOCALE_COOKIE_NAME, value: "en", domain: "127.0.0.1", path: "/" }]);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/login");
  await expect(page.locator("form")).toBeVisible();
  await noPageOverflow(page);
  await page.goto("/search");
  const header = page.locator("header").first();
  await expect(header).toBeVisible();
  expect((await header.boundingBox())!.height).toBeLessThanOrEqual(128);
  await noPageOverflow(page);
  await page.goto("/test-responsive?view=catalog");
  await expect(page.getByText("15 units available").first()).toBeVisible();
  await noPageOverflow(page);
  await page.goto("/test-responsive?view=dates");
  const dates = page.locator('input[type="date"]');
  await expect(dates).toHaveCount(2);
  for (const date of await dates.all()) {
    const bounds = await date.boundingBox();
    expect(bounds!.width, "Date values should fit without clipping the year").toBeGreaterThanOrEqual(180);
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(320);
    expect(await date.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
  }
  await noPageOverflow(page);
});
