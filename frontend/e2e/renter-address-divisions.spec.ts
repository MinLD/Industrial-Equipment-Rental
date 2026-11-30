import { test, expect } from "@playwright/test";

test("edit an existing address and save its province and ward codes", async ({ page }) => {
  let saved: Record<string, unknown> | undefined;
  await page.route("**/api/backend/api/v1/rental/me/addresses/addr-hn-1", async (route) => {
    saved = route.request().postDataJSON();
    await route.fulfill({ json: { id: "addr-hn-1", isDefault: true, ...saved } });
  });
  await page.route("**/api/backend/api/v1/rental/me/addresses", async (route) => {
    await route.fulfill({ json: [] });
  });
  await page.goto("/test-checkout");
  const address = page.locator("div").filter({ hasText: "123 Kim Mã, Phường Giảng Võ" }).filter({ has: page.getByRole("button", { name: "Sửa" }) }).last();
  await address.getByRole("button", { name: "Sửa" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: /Phường \/ xã/ }).click();
  await page.getByRole("option", { name: "Phường Ba Đình", exact: true }).click();
  await dialog.getByRole("button", { name: "Lưu thay đổi" }).click();
  await expect.poll(() => saved?.wardCode).toBe("00004");
  expect(saved?.provinceCode).toBe("01");
});
