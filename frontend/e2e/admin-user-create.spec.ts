import { expect, test, type Page } from "@playwright/test";

const adminRoleId = "0194eb8f-1111-7000-8000-000000000001";
const customerRoleId = "0194eb8f-2222-7000-8000-000000000002";
const ownerRoleId = "0194eb8f-3333-7000-8000-000000000003";
const roles = [
  { id: customerRoleId, name: "customer" },
  { id: ownerRoleId, name: "Owner" },
  { id: adminRoleId, name: "admin" },
];
const details = { fullName: "Quản trị thử nghiệm", email: "admin-test@example.com", password: "Test-password-123!" };

async function openCreateDrawer(page: Page) {
  await page.goto("/test-admin-users");
  await page.getByRole("button", { name: "Thêm người dùng", exact: true }).click();
  return page.getByRole("dialog", { name: "Thêm người dùng", exact: true });
}

async function fillDetails(page: Page) {
  await page.getByLabel("Họ tên", { exact: true }).fill(details.fullName);
  await page.getByLabel("Email", { exact: true }).fill(details.email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(details.password);
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/mock/admin-users/roles", (route) => route.fulfill({ json: { success: true, data: roles } }));
});

test("default admin selection is submitted as its real ID without touching the dropdown", async ({ page }) => {
  let captured: unknown;
  await page.route("**/api/mock/admin-users/create", (route) => {
    captured = route.request().postDataJSON();
    return route.fulfill({ json: { success: true, data: "created-user-id" } });
  });
  const drawer = await openCreateDrawer(page);
  await expect(drawer.getByRole("combobox")).toHaveValue(adminRoleId);
  await expect(drawer.getByRole("option", { name: "Owner", exact: true })).toHaveCount(0);
  await fillDetails(page);
  await drawer.getByRole("button", { name: "Tạo người dùng", exact: true }).click();
  await expect.poll(() => captured).toEqual({ ...details, roleIds: [adminRoleId] });
  await expect(drawer).not.toBeVisible();
  await expect(page.getByTestId("users-refresh-count")).toHaveText("1");
  await page.getByRole("button", { name: "Thêm người dùng", exact: true }).click();
  await expect(page.getByLabel("Họ tên", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Mật khẩu", { exact: true })).toHaveValue("");
  await expect(page.getByRole("combobox")).toHaveValue(adminRoleId);
});

test("failed creation keeps all fields and the chosen role intact for a successful retry", async ({ page }) => {
  const requests: unknown[] = [];
  await page.route("**/api/mock/admin-users/create", (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: requests.length === 1
      ? { success: false, error: { status: 400, message: "Email đã được sử dụng.", fieldErrors: { email: ["Email đã được sử dụng."] } } }
      : { success: true, data: "created-user-id" } });
  });
  const drawer = await openCreateDrawer(page);
  await fillDetails(page);
  await drawer.getByRole("combobox").selectOption(customerRoleId);
  const submit = drawer.getByRole("button", { name: "Tạo người dùng", exact: true });
  await submit.click();
  await expect(page.getByText("Email đã được sử dụng.", { exact: true })).toBeVisible();
  // Dismiss the footer toast before retrying so hovering it cannot pause auto-dismiss over the submit button.
  await page.getByRole("button", { name: "Close toast", exact: true }).click();
  await expect(drawer).toBeVisible();
  await expect(page.getByLabel("Họ tên", { exact: true })).toHaveValue(details.fullName);
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(details.email);
  await expect(page.getByLabel("Mật khẩu", { exact: true })).toHaveValue(details.password);
  await expect(drawer.getByRole("combobox")).toHaveValue(customerRoleId);
  await expect(page.getByTestId("users-refresh-count")).toHaveText("0");
  await page.getByLabel("Email", { exact: true }).fill("another-admin-test@example.com");
  await submit.click();
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1]).toEqual({ ...details, email: "another-admin-test@example.com", roleIds: [customerRoleId] });
  await expect(drawer).not.toBeVisible();
  await expect(page.getByTestId("users-refresh-count")).toHaveText("1");
});

test("loading roles cannot submit an empty role and preserves typed fields when roles arrive", async ({ page }) => {
  let releaseRoles!: () => void;
  const gate = new Promise<void>((resolve) => { releaseRoles = resolve; });
  let creates = 0;
  await page.route("**/api/mock/admin-users/roles", async (route) => {
    await gate;
    return route.fulfill({ json: { success: true, data: roles } });
  });
  await page.route("**/api/mock/admin-users/create", (route) => {
    creates++;
    return route.fulfill({ json: { success: true, data: "created-user-id" } });
  });
  const drawer = await openCreateDrawer(page);
  await expect(drawer.getByRole("combobox")).toBeDisabled();
  await fillDetails(page);
  await drawer.getByRole("button", { name: "Tạo người dùng", exact: true }).click();
  await expect(page.getByText("Vui lòng chọn vai trò hợp lệ.", { exact: true })).toBeVisible();
  expect(creates).toBe(0);
  releaseRoles();
  await expect(drawer.getByRole("combobox")).toHaveValue(adminRoleId);
  await expect(page.getByText("Vui lòng chọn vai trò hợp lệ.", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Mật khẩu", { exact: true })).toHaveValue(details.password);
  await drawer.getByRole("button", { name: "Tạo người dùng", exact: true }).click();
  await expect.poll(() => creates).toBe(1);
});

test("network errors retain the draft and an empty role list never silently selects a role", async ({ page }) => {
  await page.route("**/api/mock/admin-users/create", (route) => route.abort("failed"));
  const drawer = await openCreateDrawer(page);
  await fillDetails(page);
  await expect(drawer.getByRole("combobox")).toHaveValue(adminRoleId);
  await drawer.getByRole("button", { name: "Tạo người dùng", exact: true }).click();
  await expect(drawer.getByRole("button", { name: "Tạo người dùng", exact: true })).toBeEnabled();
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(details.email);
  await expect(page.getByLabel("Mật khẩu", { exact: true })).toHaveValue(details.password);
  await expect(drawer.getByRole("combobox")).toHaveValue(adminRoleId);

  await drawer.getByRole("button", { name: "Hủy", exact: true }).click();
  await page.route("**/api/mock/admin-users/roles", (route) => route.fulfill({ json: { success: true, data: [] } }));
  await page.getByRole("button", { name: "Thêm người dùng", exact: true }).click();
  await expect(drawer.getByRole("combobox")).toBeEnabled();
  await expect(drawer.getByRole("combobox")).toHaveValue("");
  await fillDetails(page);
  await drawer.getByRole("button", { name: "Tạo người dùng", exact: true }).click();
  await expect(page.getByText("Vui lòng chọn vai trò hợp lệ.", { exact: true })).toBeVisible();
});
