import { test, expect, type Page, type Route } from "@playwright/test";

const itemId = "10000000-0000-4000-8000-000000000001";
const unitId = (n: number) => `20000000-0000-4000-8000-00000000000${n}`;
const beforeId = (n: number) => `30000000-0000-4000-8000-00000000000${n}`;
const afterId = (n: number) => `40000000-0000-4000-8000-00000000000${n}`;
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jV1sAAAAASUVORK5CYII=", "base64");

const batchRoute = "**/api/backend/api/v1/rental/items/*/evidence/access";

function requestedMedia(route: Route): string[] {
  expect(route.request().method()).toBe("POST");
  return route.request().postDataJSON().mediaIds;
}

function signedAccess(mediaId: string, filename = mediaId) {
  return { mediaId, url: `https://evidence.test/${filename}.png`, expiresAtUtc: new Date(Date.now() + 60_000).toISOString() };
}

async function setup(page: Page) {
  await page.route("https://evidence.test/**", (route) => route.fulfill({ contentType: "image/png", body: png }));
  await page.route(batchRoute, (route) => route.fulfill({ json: requestedMedia(route).map((id) => signedAccess(id)) }));
  await page.goto("/test-handover?view=evidence");
}

async function upload(page: Page, index: number, mediaId: string) {
  await page.route("**/api/backend/api/v1/media/uploads", (route) => route.fulfill({ json: [{
    index: 0, error: null, media: { mediaId, previewUrl: `https://evidence.test/${mediaId}.png`, contentType: "image/png", originalFileName: "machine.png", status: "Ready", sizeBytes: png.length },
  }] }));
  await page.getByRole("dialog").locator('input[type="file"]').nth(index).setInputFiles({ name: "machine.png", mimeType: "image/png", buffer: png });
  await expect(page.getByRole("dialog").getByAltText(new RegExp(`Ảnh trả máy.*${index + 1}\\)`))).toBeVisible();
}

test("renter sees handover photos for both machines before acknowledging and can enlarge them", async ({ page }) => {
  await setup(page);
  await page.getByRole("button", { name: "Mở nhận máy" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Ghi chú bàn giao máy 1")).toBeVisible();
  await expect(dialog.getByText("Ghi chú bàn giao máy 2")).toBeVisible();
  const photos = dialog.getByAltText("Ảnh nhà cung cấp bàn giao 1", { exact: true });
  await expect(photos).toHaveCount(2);
  await expect(photos.nth(0)).toHaveAttribute("src", `https://evidence.test/${beforeId(1)}.png`);
  await expect(photos.nth(1)).toHaveAttribute("src", `https://evidence.test/${beforeId(2)}.png`);
  await dialog.getByRole("button", { name: "Phóng to ảnh nhà cung cấp bàn giao 1" }).first().click({ position: { x: 8, y: 8 } });
  await expect(page.getByAltText("Ảnh nhà cung cấp bàn giao", { exact: true })).toBeVisible();
});

test("return sends each machine's own photos and requires evidence for every selected machine", async ({ page }) => {
  await setup(page);
  const submitted: unknown[] = [];
  await page.route(`**/api/backend/api/v1/rental/items/${itemId}/return-requests`, (route) => {
    submitted.push(route.request().postDataJSON());
    return route.fulfill({ json: { returnRequestId: unitId(1) } });
  });
  await page.getByRole("button", { name: "Mở trả máy" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Xác nhận gửi yêu cầu trả" }).click();
  await expect(page.getByText(/Vui lòng thêm ít nhất một ảnh/)).toBeVisible();
  expect(submitted).toHaveLength(0);
  await upload(page, 0, afterId(1));
  await dialog.getByRole("button", { name: "Xác nhận gửi yêu cầu trả" }).click();
  expect(submitted).toHaveLength(0);
  await upload(page, 1, afterId(2));
  await dialog.getByRole("button", { name: "Xác nhận gửi yêu cầu trả" }).click();
  await expect.poll(() => submitted.length).toBe(1);
  expect(submitted[0]).toMatchObject({ units: [
    { rentalUnitAssignmentId: unitId(1), mediaIds: [afterId(1)] },
    { rentalUnitAssignmentId: unitId(2), mediaIds: [afterId(2)] },
  ] });
});

test("deselected machine photos are excluded and submit waits for uploads to finish", async ({ page }) => {
  await setup(page);
  await page.getByRole("button", { name: "Mở trả máy" }).click();
  const dialog = page.getByRole("dialog");
  let finishUpload!: () => void;
  const uploadGate = new Promise<void>((resolve) => { finishUpload = resolve; });
  await page.route("**/api/backend/api/v1/media/uploads", async (route) => {
    await uploadGate;
    await route.fulfill({ json: [{ index: 0, error: null, media: { mediaId: afterId(1), previewUrl: `https://evidence.test/return.png`, contentType: "image/png", status: "Ready" } }] });
  });
  await dialog.locator('input[type="file"]').first().setInputFiles({ name: "one.png", mimeType: "image/png", buffer: png });
  await expect(dialog.getByRole("button", { name: "Xác nhận gửi yêu cầu trả" })).toBeDisabled();
  finishUpload();
  await expect(dialog.getByRole("button", { name: "Xác nhận gửi yêu cầu trả" })).toBeEnabled();
  await dialog.getByRole("checkbox", { name: "Máy #2" }).uncheck();
  let payload: { units: unknown[] } | undefined;
  await page.route(`**/api/backend/api/v1/rental/items/${itemId}/return-requests`, (route) => {
    payload = route.request().postDataJSON();
    return route.fulfill({ json: { returnRequestId: unitId(1) } });
  });
  await dialog.getByRole("button", { name: "Xác nhận gửi yêu cầu trả" }).click();
  await expect.poll(() => payload?.units).toEqual([{ rentalUnitAssignmentId: unitId(1), mediaIds: [afterId(1)] }]);
});

test("supplier comparison shows handover and renter return photos for the same machine", async ({ page }) => {
  await setup(page);
  await page.route(`**/supplier/sub-orders/*/items/${itemId}/units/${unitId(1)}`, (route) => route.fulfill({ json: {
    rentalItemId: itemId, equipmentListingId: itemId, name: "Máy 1",
    unit: { assignmentId: unitId(1), assetId: unitId(1), status: "HANDED_OVER", returnCondition: null, handoverCondition: "NORMAL", handoverMediaIds: [beforeId(1)] },
    renterReturnEvidence: [{ returnRequestId: itemId, actualReturnAt: "2026-11-25T00:00:00Z", submittedAt: "2026-11-25T00:00:00Z", note: "Đã trả máy 1", mediaIds: [afterId(1)], status: "PENDING_SUPPLIER_CONFIRMATION" }],
  } }));
  await page.getByText(/So sánh ảnh trước–sau/).click();
  await expect(page.getByAltText("Ảnh lúc bàn giao 1", { exact: true })).toHaveAttribute("src", `https://evidence.test/${beforeId(1)}.png`);
  await expect(page.getByAltText("Ảnh người thuê gửi trả 1", { exact: true })).toHaveAttribute("src", `https://evidence.test/${afterId(1)}.png`);
});

test("unavailable private photos show a retry and never fall back to public content URLs", async ({ page }) => {
  await setup(page);
  const publicRequests: string[] = [];
  let accessRequests = 0;
  page.on("request", (request) => { if (/\/media\/.*\/content/.test(request.url())) publicRequests.push(request.url()); });
  await page.route(batchRoute, (route) => {
    accessRequests++;
    return route.fulfill({ status: 404, json: { detail: "Not found" } });
  });
  await page.getByRole("button", { name: "Mở nhận máy" }).click();
  await expect(page.getByRole("button", { name: "Thử lại", exact: true })).toHaveCount(2);
  expect(accessRequests).toBe(2);
  expect(publicRequests).toEqual([]);
});

test("supplier return photo recovers automatically from a transient access failure after each reload", async ({ page }) => {
  await setup(page);
  let accessRequests = 0;
  await page.route(batchRoute, async (route) => {
    if (!requestedMedia(route).includes(afterId(1))) return route.fallback();
    if (++accessRequests % 2 === 1) {
      await route.fulfill({ status: 503, json: { detail: "Storage temporarily unavailable" } });
    } else {
      await route.fallback();
    }
  });
  await page.route(`**/supplier/sub-orders/*/items/${itemId}/units/${unitId(1)}`, (route) => route.fulfill({ json: {
    rentalItemId: itemId, equipmentListingId: itemId, name: "Máy 1",
    unit: { assignmentId: unitId(1), assetId: unitId(1), status: "HANDED_OVER", returnCondition: null, handoverMediaIds: [] },
    renterReturnEvidence: [{ returnRequestId: itemId, actualReturnAt: "2026-11-25T00:00:00Z", submittedAt: "2026-11-25T00:00:00Z", note: null, mediaIds: [afterId(1)], status: "PENDING_SUPPLIER_CONFIRMATION" }],
  } }));

  for (const expectedRequests of [2, 4]) {
    await page.getByText(/So sánh ảnh trước–sau/).click();
    const image = page.getByAltText("Ảnh người thuê gửi trả 1", { exact: true });
    await expect(image).toHaveJSProperty("naturalWidth", 1);
    await expect(page.getByRole("button", { name: "Thử lại", exact: true })).toHaveCount(0);
    expect(accessRequests).toBe(expectedRequests);
    if (expectedRequests === 2) await page.reload();
  }
});

test("expired image URLs are renewed once and the lightbox reuses the loaded image immediately", async ({ page }) => {
  await setup(page);
  let accessRequests = 0;
  await page.route(batchRoute, (route) => {
    const ids = requestedMedia(route);
    if (!ids.includes(beforeId(1))) return route.fallback();
    accessRequests++;
    return route.fulfill({ json: ids.map((id) => signedAccess(id, id === beforeId(1) ? `attempt-${accessRequests}` : id)) });
  });
  await page.route("https://evidence.test/attempt-1.png", (route) => route.fulfill({ status: 403 }));
  await page.getByRole("button", { name: "Mở nhận máy" }).click();
  const thumbnail = page.getByAltText("Ảnh nhà cung cấp bàn giao 1", { exact: true }).first();
  await expect(thumbnail).toHaveAttribute("src", "https://evidence.test/attempt-2.png");
  await expect.poll(() => thumbnail.evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Phóng to ảnh nhà cung cấp bàn giao 1" }).first().click();
  await expect(page.getByAltText("Ảnh nhà cung cấp bàn giao", { exact: true })).toHaveAttribute("src", "https://evidence.test/attempt-2.png");
  expect(accessRequests).toBe(2);
});

test("per-machine return photos fit a mobile dialog", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  await page.getByRole("button", { name: "Mở trả máy" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Ảnh máy lúc trả (0/10) *")).toHaveCount(2);
  await expect(dialog.getByAltText("Ảnh nhà cung cấp bàn giao 1", { exact: true })).toHaveCount(2);
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("mobile-return-evidence.png") });
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 640 }]) {
  test(`return actions and photo removal stay reachable at ${viewport.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await setup(page);
    await page.getByRole("button", { name: "Mở trả máy" }).click();
    const dialog = page.getByRole("dialog");
    const submit = dialog.getByRole("button", { name: "Xác nhận gửi yêu cầu trả" });
    await expect(submit).toBeInViewport({ ratio: 1 });
    const position = await submit.boundingBox();
    const scrollBody = page.getByTestId("return-request-scroll-body");
    await scrollBody.evaluate((body) => { body.scrollTop = body.scrollHeight; });
    await expect(submit).toBeInViewport({ ratio: 1 });
    expect((await submit.boundingBox())?.y).toBe(position?.y);
    await scrollBody.evaluate((body) => { body.scrollTop = 0; });
    await upload(page, 0, afterId(1));
    const remove = dialog.getByRole("button", { name: "Xóa ảnh 1 máy (00000001)", exact: true });
    await remove.scrollIntoViewIfNeeded();
    expect(await remove.evaluate((button) => {
      const rect = button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    })).toBe(true);
    await page.screenshot({ path: testInfo.outputPath("return-actions-visible.png") });
    await remove.click();
    await expect(dialog.getByAltText("Ảnh trả máy (00000001) 1", { exact: true })).toHaveCount(0);
    await expect(submit).toBeInViewport({ ratio: 1 });
  });
}

test("supplier comparison and image downloads use skeletons with no visible loading text", async ({ page }, testInfo) => {
  await setup(page);
  let finishDetail!: () => void;
  const detailGate = new Promise<void>((resolve) => { finishDetail = resolve; });
  let finishImage!: () => void;
  const imageGate = new Promise<void>((resolve) => { finishImage = resolve; });
  await page.route(`https://evidence.test/${beforeId(1)}.png`, async (route) => {
    await imageGate;
    await route.fulfill({ contentType: "image/png", body: png });
  });
  await page.route(`**/supplier/sub-orders/*/items/${itemId}/units/${unitId(1)}`, async (route) => {
    await detailGate;
    await route.fulfill({ json: {
      rentalItemId: itemId, equipmentListingId: itemId, name: "Máy 1",
      unit: { assignmentId: unitId(1), assetId: unitId(1), status: "HANDED_OVER", returnCondition: null, handoverCondition: "NORMAL", handoverMediaIds: [beforeId(1)], returnMediaIds: [] },
      renterReturnEvidence: [],
    } });
  });
  await page.getByText(/So sánh ảnh trước–sau/).click();
  const comparison = page.getByRole("status", { name: "Đang tải ảnh đối chiếu", exact: true });
  await expect(comparison.locator('[data-slot="skeleton"]')).toHaveCount(6);
  await expect(page.getByText("Đang tải ảnh đối chiếu...", { exact: true })).toHaveCount(0);
  finishDetail();
  const imagePlaceholder = page.getByRole("status", { name: "Đang tải Ảnh lúc bàn giao 1", exact: true });
  await expect(imagePlaceholder).toBeVisible();
  await expect(page.getByText("0", { exact: true })).toHaveCount(0);
  finishImage();
  await expect(imagePlaceholder).toHaveCount(0);
  await page.getByRole("button", { name: "Phóng to ảnh lúc bàn giao 1", exact: true }).click({ position: { x: 8, y: 8 } });
  const enlarged = page.getByAltText("Ảnh lúc bàn giao", { exact: true });
  await expect(enlarged).toBeVisible();
  expect((await enlarged.boundingBox())!.height).toBeGreaterThan(200);
  await page.screenshot({ path: testInfo.outputPath("supplier-enlarged-evidence.png") });
});

test("an uncached lightbox shows an image-sized skeleton until the photo is available", async ({ page }) => {
  await setup(page);
  let releaseAccess!: () => void;
  const accessGate = new Promise<void>((resolve) => { releaseAccess = resolve; });
  await page.route(batchRoute, async (route) => {
    await accessGate;
    await route.fulfill({ json: requestedMedia(route).map((id) => signedAccess(id)) });
  });
  await page.getByRole("button", { name: "Mở trả máy" }).click();
  await page.getByRole("button", { name: "Phóng to ảnh nhà cung cấp bàn giao 1" }).first().click();
  const enlarged = page.getByRole("dialog", { name: "Ảnh nhà cung cấp bàn giao", exact: true });
  const placeholder = enlarged.getByRole("status", { name: "Đang tải Ảnh nhà cung cấp bàn giao", exact: true });
  await expect(placeholder).toBeVisible();
  expect((await placeholder.boundingBox())!.height).toBeGreaterThan(200);
  releaseAccess();
  await expect(placeholder).toHaveCount(0);
  await expect(enlarged.getByAltText("Ảnh nhà cung cấp bàn giao", { exact: true })).toBeVisible();
});
