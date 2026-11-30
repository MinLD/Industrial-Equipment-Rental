import { test, expect, type Page } from "@playwright/test";

async function openCheckout(page: Page) {
  await page.route("**/api/v1/inventory/warehouse/**", (route) => route.fulfill({ status: 404, json: {} }));
  await page.route("**/api/v1/rental/checkout/preview", (route) => {
    const quantity = route.request().postDataJSON().buyNow.quantity;
    return route.fulfill({ json: { totalRentalAmount: quantity * 7_500_000, totalDepositAmount: quantity * 5_000_000, deliveryFee: 0, returnFee: 0, totalAmount: quantity * 12_500_000 } });
  });
  await page.goto("/test-checkout");
  await expect(page.locator('[data-testid="test-checkout-harness"][data-hydrated="true"]')).toBeVisible();
  await expect(page.getByRole("button", { name: "Gửi đơn và thanh toán" })).toBeEnabled();
}

test("changing quantity updates the quote and checkout request without losing entered information", async ({ page }, testInfo) => {
  await openCheckout(page);
  await page.locator("#checkout-terms").check();
  const note = page.getByPlaceholder(/Gọi trước khi giao/);
  await note.fill("Gọi trước 30 phút");
  await page.getByRole("button", { name: "Tăng số lượng thuê" }).click();
  await expect(page.getByRole("spinbutton", { name: "Số lượng thuê" })).toHaveValue("2");
  await expect(page).toHaveURL(/quantity=2/);
  await expect(page.locator("aside").getByText("25.000.000 VND", { exact: true })).toBeVisible();
  await expect(note).toHaveValue("Gọi trước 30 phút");
  await expect(page.locator("#checkout-terms")).toBeChecked();
  await page.locator("aside").screenshot({ path: testInfo.outputPath("checkout-quantity-and-terms.png") });
  let submitted: { buyNow: { quantity: number }; expectedTotalAmount: number; deliveryNote: string } | undefined;
  let finishSubmit!: () => void;
  const submitGate = new Promise<void>((resolve) => { finishSubmit = resolve; });
  await page.route("**/api/v1/rental/checkout", async (route) => {
    submitted = route.request().postDataJSON();
    await submitGate;
    return route.fulfill({ status: 400, json: { detail: "Dừng ở bước kiểm thử" } });
  });
  await page.getByRole("button", { name: "Gửi đơn và thanh toán" }).click();
  await expect.poll(() => submitted?.buyNow.quantity).toBe(2);
  expect(submitted?.expectedTotalAmount).toBe(25_000_000);
  expect(submitted?.deliveryNote).toBe("Gọi trước 30 phút");
  await expect(page.getByRole("spinbutton", { name: "Số lượng thuê" })).toBeDisabled();
  finishSubmit();
});

test("quantity cannot be empty, fractional, below one or above available stock", async ({ page }) => {
  await openCheckout(page);
  const quantity = page.getByRole("spinbutton", { name: "Số lượng thuê" });
  const submit = page.getByRole("button", { name: "Gửi đơn và thanh toán" });
  await expect(page.getByRole("button", { name: "Giảm số lượng thuê" })).toBeDisabled();
  for (const value of ["", "0", "1.5", "6"]) {
    await quantity.fill(value);
    await expect(quantity).toHaveAttribute("aria-invalid", "true");
    await expect(submit).toBeDisabled();
  }
  await quantity.fill("5");
  await expect(page.getByRole("button", { name: "Tăng số lượng thuê" })).toBeDisabled();
  await expect(submit).toBeEnabled();
  await quantity.fill("05");
  await expect(submit).toBeEnabled();
});

test("a stale quantity quote cannot overwrite the latest quote and failures block checkout", async ({ page }) => {
  await openCheckout(page);
  let finishOldQuote!: () => void;
  const oldQuoteGate = new Promise<void>((resolve) => { finishOldQuote = resolve; });
  await page.route("**/api/v1/rental/checkout/preview", async (route) => {
    const quantity = route.request().postDataJSON().buyNow.quantity;
    if (quantity === 2) await oldQuoteGate;
    if (quantity === 4) return route.fulfill({ status: 409, json: { detail: "Không đủ máy cho khoảng ngày đã chọn" } });
    await route.fulfill({ json: { totalRentalAmount: quantity * 7_500_000, totalDepositAmount: quantity * 5_000_000, deliveryFee: 0, returnFee: 0, totalAmount: quantity * 12_500_000 } });
  });
  const pending = page.waitForRequest((request) => request.url().endsWith("/checkout/preview") && request.postDataJSON().buyNow?.quantity === 2);
  await page.getByRole("button", { name: "Tăng số lượng thuê" }).click();
  await pending;
  await expect(page.getByRole("button", { name: "Gửi đơn và thanh toán" })).toBeDisabled();
  await page.getByRole("button", { name: "Tăng số lượng thuê" }).click();
  await expect(page.locator("aside").getByText("37.500.000 VND", { exact: true })).toBeVisible();
  finishOldQuote();
  await expect(page.locator("aside").getByText("37.500.000 VND", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Tăng số lượng thuê" }).click();
  await expect(page.getByText("Không đủ máy cho khoảng ngày đã chọn", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Gửi đơn và thanh toán" })).toBeDisabled();
  await page.getByRole("button", { name: "Giảm số lượng thuê" }).click();
  await expect(page.getByRole("button", { name: "Gửi đơn và thanh toán" })).toBeEnabled();
});

test("rental terms link is highlighted, opens separately and does not accept the terms automatically", async ({ page }) => {
  await openCheckout(page);
  const link = page.getByRole("link", { name: /điều khoản thuê thiết bị/ });
  await expect(link).toHaveAttribute("href", "/rental-policy");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveClass(/text-primary/);
  const popupPromise = page.waitForEvent("popup");
  await link.click();
  const popup = await popupPromise;
  await expect(popup).toHaveURL(/\/rental-policy$/);
  await expect(page.locator("#checkout-terms")).not.toBeChecked();
  await popup.close();
});
