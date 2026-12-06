import { test, expect } from "@playwright/test";

// Valid 1x1 PNG image buffer
const sampleImageBuffer = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

const validMockReviewDetail = {
  reviewId: "0194eb8f-3333-7000-8000-000000000003",
  orderId: "0194eb8f-1111-7000-8000-000000000001",
  itemId: "0194eb8f-2222-7000-8000-000000000002",
  direction: "renter_to_supplier_listing",
  authorId: "0194eb8f-4444-7000-8000-000000000004",
  subjectId: "0194eb8f-5555-7000-8000-000000000005",
  rating: 5,
  comment: "Thiết bị hoạt động rất tốt.",
  authorState: "ACTIVE",
  moderationState: "APPROVED",
  version: 1,
  createdAt: "2026-11-01T00:00:00Z",
};

test.describe("Persisted review photos and report actions", () => {
  const reviewId = validMockReviewDetail.reviewId;
  const firstMedia = "0194eb8f-7777-7000-8000-000000000007";
  const secondMedia = "0194eb8f-8888-7000-8000-000000000008";

  test.beforeEach(async ({ page, context }) => {
    await context.addCookies([{ name: "refreshToken", value: "mock-refresh-token", domain: "127.0.0.1", path: "/" }]);
    await page.route("**/api/v1/auth/users/me", (route) => route.fulfill({ json: { id: validMockReviewDetail.authorId } }));
    await page.route("**/api/v1/reviews/*/media/*/access", (route) => route.fulfill({ json: {
      mediaId: route.request().url().split("/media/")[1].split("/access")[0],
      url: "https://mock-storage.test/persisted-review.png?signature=original",
      expiresAtUtc: "2027-12-01T00:00:00Z",
    } }));
    await page.route("https://mock-storage.test/persisted-review.png*", (route) => route.fulfill({ contentType: "image/png", body: sampleImageBuffer }));
  });

  test("account photos come from GET media, can be added without editing expired content, and survive reload", async ({ page }) => {
    const attachments = [{ mediaId: firstMedia, mediaType: "image/png", version: 7 }];
    let contentEdits = 0;
    let releaseUpload!: () => void;
    const uploadGate = new Promise<void>((resolve) => { releaseUpload = resolve; });
    let uploadStarted!: () => void;
    const uploadRequested = new Promise<void>((resolve) => { uploadStarted = resolve; });
    await page.route("**/api/v1/reviews/*", (route) => {
      if (route.request().method() === "PUT") {
        contentEdits++;
        return route.fulfill({ status: 422, json: { detail: "Đã hết hạn sửa nội dung." } });
      }
      return route.fulfill({ headers: { etag: '"7"' }, json: {
        ...validMockReviewDetail, version: 7, comment: "Đánh giá đã lưu trong tài khoản",
        canEditUntil: "2020-01-01T00:00:00Z",
      } });
    });
    await page.route("**/api/v1/reviews/*/media", (route) => {
      if (route.request().method() === "POST") {
        expect(route.request().postDataJSON()).toEqual({ mediaId: secondMedia, mediaType: "image/png" });
        expect(route.request().headers()["if-match"]).toBe('"7"');
        attachments.push({ mediaId: secondMedia, mediaType: "image/png", version: 8 });
        return route.fulfill({ status: 201, json: attachments[1], headers: { etag: '"8"' } });
      }
      return route.fulfill({ json: attachments });
    });
    await page.route("**/api/v1/media/uploads", async (route) => {
      uploadStarted();
      await uploadGate;
      await route.fulfill({ json: [{ index: 0, fileName: "photo.png", media: {
        mediaId: secondMedia, contentType: "image/png", previewUrl: "https://mock-storage.test/persisted-review.png",
        originalFileName: "photo.png", sizeBytes: sampleImageBuffer.length, status: "Ready",
      } }] });
    });
    await page.goto("/test-reviews");
    await page.getByRole("button", { name: "Open account review", exact: true }).click();
    const card = page.getByTestId("account-review");
    await expect(card.getByRole("img", { name: "Ảnh đính kèm đánh giá", exact: true })).toHaveCount(1);
    await card.getByRole("button", { name: /Chỉnh sửa đánh giá/ }).click();
    const save = page.getByRole("button", { name: "Lưu thay đổi", exact: true });
    await expect(save).toBeVisible();
    await page.locator('input[type="file"]').setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: sampleImageBuffer });
    await uploadRequested;
    await expect(save).toBeDisabled();
    releaseUpload();
    await expect(save).toBeEnabled();
    await expect(page.getByRole("button", { name: "Gỡ ảnh đánh giá 2", exact: true })).toBeVisible();
    await save.click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(card.getByRole("img", { name: "Ảnh đính kèm đánh giá", exact: true })).toHaveCount(2);
    expect(contentEdits).toBe(0);
    await page.reload();
    await page.getByRole("button", { name: "Open account review", exact: true }).click();
    const photos = page.getByTestId("account-review").getByRole("img", { name: "Ảnh đính kèm đánh giá", exact: true });
    await expect(photos).toHaveCount(2);
    await expect.poll(() => photos.evaluateAll((images) => images.every((image) => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
  });

  test("public review has a visible report button and submits the selected reason", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 559, height: 853 });
    await page.route("**/api/v1/reviews/*/media", (route) => route.fulfill({ json: [] }));
    let reportedReason = "";
    await page.route("**/api/v1/reviews/*/reports", (route) => {
      reportedReason = route.request().postDataJSON().reason;
      expect(route.request().headers()["idempotency-key"]).toBeTruthy();
      return route.fulfill({ status: 201, json: {} });
    });
    await page.goto("/test-reviews");
    await page.getByRole("button", { name: "Open public review", exact: true }).click();
    const card = page.getByTestId("account-review");
    const report = card.getByRole("button", { name: /Báo cáo đánh giá của/ });
    await expect(report).toHaveText("Báo cáo");
    await report.click();
    const submit = page.getByRole("button", { name: "Gửi báo cáo", exact: true });
    await expect(submit).toBeVisible();
    await expect(submit).toBeInViewport();
    const colors = await submit.evaluate((button) => {
      const style = getComputedStyle(button);
      return { background: style.backgroundColor, text: style.color };
    });
    expect(colors.background).not.toBe("rgba(0, 0, 0, 0)");
    expect(colors.background).not.toBe("transparent");
    expect(colors.text).not.toBe(colors.background);
    await page.screenshot({ path: testInfo.outputPath("review-report-dialog.png") });
    await page.getByLabel("Lý do khác", { exact: true }).check();
    await page.getByLabel(/Mô tả chi tiết/).fill("Nội dung nhận xét không liên quan");
    await submit.click();
    await expect(card.getByRole("button", { name: /Đã báo cáo đánh giá/ })).toBeDisabled();
    expect(reportedReason).toBe("Nội dung nhận xét không liên quan");
  });

  test("view dialog sends quoted review versions when adding multiple photos and deleting despite opaque response ETags", async ({ page }) => {
    const thirdMedia = "0194eb8f-9999-7000-8000-000000000009";
    const media = [{ mediaId: firstMedia, mediaType: "image/png" }];
    const uploadIds = [secondMedia, thirdMedia];
    let version = 7;
    let uploads = 0;
    const mutations: string[] = [];

    await page.route(`**/api/v1/reviews/${reviewId}`, (route) => route.fulfill({
      json: { ...validMockReviewDetail, version },
      headers: { ETag: `W/"gateway-version-${version}"` },
    }));
    await page.route(`**/api/v1/reviews/${reviewId}/media`, (route) => {
      if (route.request().method() === "GET") return route.fulfill({ json: media });
      const ifMatch = route.request().headers()["if-match"];
      mutations.push(`POST ${ifMatch}`);
      expect(ifMatch).toBe(`"${version}"`);
      const added = route.request().postDataJSON();
      media.push(added);
      version++;
      return route.fulfill({ status: 201, json: { ...added, version }, headers: { ETag: `"v${version}"` } });
    });
    await page.route(`**/api/v1/reviews/${reviewId}/media/${secondMedia}`, (route) => {
      const ifMatch = route.request().headers()["if-match"];
      mutations.push(`DELETE ${ifMatch}`);
      expect(ifMatch).toBe(`"${version}"`);
      media.splice(media.findIndex((item) => item.mediaId === secondMedia), 1);
      version++;
      return route.fulfill({ status: 204, headers: { ETag: `"v${version}"` } });
    });
    await page.route("**/api/v1/media/uploads", (route) => {
      const mediaId = uploadIds[uploads++];
      return route.fulfill({ json: [{ index: 0, media: {
        mediaId, contentType: "image/png", status: "Ready", originalFileName: "photo.png", sizeBytes: sampleImageBuffer.length,
      } }] });
    });

    await page.goto("/test-reviews");
    await page.locator("#btn-open-view-dialog").click();
    const dialog = page.getByRole("dialog");
    const removeButtons = dialog.getByRole("button", { name: "Xóa tệp đính kèm này", exact: true });
    await expect(removeButtons).toHaveCount(1);
    await page.getByTestId("review-view-file-input").setInputFiles({
      name: "first.png", mimeType: "image/png", buffer: sampleImageBuffer,
    });
    await expect(removeButtons).toHaveCount(2);
    await page.getByTestId("review-view-file-input").setInputFiles({
      name: "second.png", mimeType: "image/png", buffer: sampleImageBuffer,
    });
    await expect(removeButtons).toHaveCount(3);
    await expect(dialog.getByText("Lỗi đính kèm", { exact: true })).toHaveCount(0);
    await removeButtons.nth(1).click();
    await expect(removeButtons).toHaveCount(2);
    expect(uploads).toBe(2);
    expect(mutations).toEqual(['POST "7"', 'POST "8"', 'DELETE "9"']);
  });

  test("received review remains readable and reportable when the media request fails", async ({ page }) => {
    await page.route("**/api/v1/auth/users/me", (route) => route.fulfill({ json: { id: validMockReviewDetail.subjectId } }));
    await page.route("**/api/v1/reviews/*", (route) => route.fulfill({ json: validMockReviewDetail, headers: { etag: '"1"' } }));
    await page.route("**/api/v1/reviews/*/media", (route) => route.fulfill({ status: 503, json: { detail: "Media temporarily unavailable" } }));
    await page.goto("/test-reviews");
    await page.locator("#btn-open-view-dialog").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(validMockReviewDetail.comment, { exact: true })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Báo cáo đánh giá", exact: true })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Thêm tệp", exact: true })).toHaveCount(0);
    await expect(dialog.getByText("Chưa tải được ảnh đính kèm. Vui lòng thử lại.")).toBeVisible();
    await dialog.getByRole("button", { name: "Báo cáo đánh giá", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Báo cáo đánh giá vi phạm", exact: true })).toBeVisible();
    expect(reviewId).toBe(validMockReviewDetail.reviewId);
  });
});

test.describe("Review Dialog Lifecycle, Media Queue & Supplier Refresh Browser Suite", () => {
  test.beforeEach(async ({ context, page }) => {
    await page.route("**/api/v1/auth/users/me", (route) => route.fulfill({
      json: { id: validMockReviewDetail.authorId },
    }));
    // Collect browser errors
    page.on("pageerror", (err) => {
      console.warn("[Browser PageError]", err.message);
    });

    // Set mock auth cookie so authApiClient does not fail with MissingCookie
    await context.addCookies([
      {
        name: "refreshToken",
        value: "mock-refresh-token",
        domain: "127.0.0.1",
        path: "/",
      },
    ]);
  });

  // ==========================================
  // EXISTING TESTS (PRESERVED & UNCHANGED)
  // ==========================================

  test("expired rental items do not show review loading errors while completed items can retry unknown status", async ({ page }) => {
    await page.goto("/test-reviews");
    const action = page.getByTestId("review-action-harness");
    await page.locator("#btn-set-expired-review-item").click();
    await expect(action.getByText("Chưa tải được trạng thái đánh giá", { exact: true })).toHaveCount(0);
    await expect(action.getByRole("button", { name: "Đánh giá", exact: true })).toHaveCount(0);

    await page.locator("#btn-set-unknown-review-status").click();
    await expect(action.getByText("Chưa tải được trạng thái đánh giá", { exact: true })).toBeVisible();
    await action.getByRole("button", { name: "Tải lại", exact: true }).click();
    await expect(action.getByRole("button", { name: "Xem đánh giá", exact: true })).toBeVisible();
  });

  test("order detail actions hide review controls before completion and preserve real loading errors afterward", async ({ page }) => {
    await page.goto("/test-reviews");
    const detail = page.getByTestId("renter-detail-actions");
    const status = detail.getByLabel("Trạng thái thiết bị trong chi tiết đơn");
    for (const value of ["PENDING_PAYMENT", "PENDING_SUPPLIER_CONFIRMATION", "AWAITING_HANDOVER", "IN_RENTAL", "PENDING_SETTLEMENT", "REJECTED", "EXPIRED", "CANCELLED"]) {
      await status.selectOption(value);
      await expect(detail.getByText("Chưa tải được trạng thái đánh giá", { exact: true })).toHaveCount(0);
      await expect(detail.getByText("Hết hạn đánh giá", { exact: true })).toHaveCount(0);
      await expect(detail.getByRole("button", { name: "Đánh giá", exact: true })).toHaveCount(0);
    }
    await status.selectOption("COMPLETED");
    await expect(detail.getByText("Chưa tải được trạng thái đánh giá", { exact: true })).toBeVisible();
    await expect(detail.getByRole("button", { name: "Tải lại", exact: true })).toBeVisible();
  });

  test("terminal upload failure rotates its key once, keeps the same file and existing review, and completes the shared order form", async ({ page }, testInfo) => {
    let creates = 0;
    const keys: string[] = [];
    const bytes: string[] = [];
    let releaseUpload!: () => void;
    const gate = new Promise<void>((resolve) => { releaseUpload = resolve; });
    await page.route("**/api/v1/reviews", (route) => {
      creates++;
      return route.fulfill({ json: { reviewId: validMockReviewDetail.reviewId, version: 1 } });
    });
    await page.route("**/api/v1/media/uploads", async (route) => {
      keys.push(route.request().headers()["idempotency-key"]);
      const body = route.request().postDataBuffer()!;
      bytes.push(body.subarray(body.indexOf("\r\n\r\n") + 4, body.lastIndexOf("\r\n--")).toString("base64"));
      if (keys.length === 1) return route.fulfill({ json: [{ index: 0, fileName: "photo.png", media: null,
        error: { code: "UploadNotRetryable", message: "Lần tải trước đã hết hạn hoặc bị từ chối. Hãy dùng Idempotency-Key mới." },
      }] });
      await gate;
      return route.fulfill({ json: [{ index: 0, media: {
        mediaId: "0194eb8f-7777-7000-8000-000000000007", contentType: "image/png", status: "Ready",
      } }] });
    });
    await page.route("**/api/v1/reviews/*/media", (route) => {
      expect(route.request().headers()["if-match"]).toBe('"1"');
      return route.fulfill({ json: { mediaId: "0194eb8f-7777-7000-8000-000000000007", mediaType: "image/png", version: 2 } });
    });
    await page.goto("/test-reviews");
    await page.getByRole("button", { name: "Đánh giá thiết bị", exact: true }).click();
    const dialog = page.getByRole("dialog");
    const cancel = dialog.getByRole("button", { name: "Hủy", exact: true });
    const submit = dialog.getByRole("button", { name: "Gửi đánh giá", exact: true });
    const cancelBox = (await cancel.boundingBox())!;
    const submitBox = (await submit.boundingBox())!;
    expect(submitBox.x - cancelBox.x - cancelBox.width).toBeGreaterThanOrEqual(7);
    await page.getByTestId("review-create-file-input").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: sampleImageBuffer });
    await page.screenshot({ path: testInfo.outputPath("shared-review-form.png") });
    await submit.click();
    await expect.poll(() => keys.length).toBe(2);
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId("write-review-refresh-count")).toHaveText("0");
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).not.toBe(keys[0]);
    expect(bytes[0]).toBe(bytes[1]);
    releaseUpload();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId("write-review-refresh-count")).toHaveText("1");
    expect(creates).toBe(1);
    expect(keys).toHaveLength(2);
  });

  test("repeated terminal upload errors stop after one fresh attempt and preserve the queue for manual retry", async ({ page }) => {
    let creates = 0;
    const keys: string[] = [];
    await page.route("**/api/v1/reviews", (route) => {
      creates++;
      return route.fulfill({ json: { reviewId: validMockReviewDetail.reviewId, version: 1 } });
    });
    await page.route("**/api/v1/media/uploads", (route) => {
      keys.push(route.request().headers()["idempotency-key"]);
      return route.fulfill({ json: [{ index: 0, fileName: "photo.png", media: null,
        error: { code: "UploadNotRetryable", message: "Upload expired" },
      }] });
    });
    await page.goto("/test-reviews");
    await page.getByRole("button", { name: "Đánh giá", exact: true }).click();
    await page.getByTestId("review-create-file-input").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: sampleImageBuffer });
    await page.getByRole("button", { name: "Gửi đánh giá", exact: true }).click();
    await expect(page.getByText("Tải tệp thất bại", { exact: true })).toBeVisible();
    expect(keys).toHaveLength(2);
    await page.getByRole("button", { name: "Thử lại và tiếp tục", exact: true }).click();
    await expect.poll(() => keys.length).toBe(4);
    await expect(page.getByText("Tải tệp thất bại", { exact: true })).toBeVisible();
    expect(new Set(keys).size).toBe(4);
    expect(creates).toBe(1);
  });

  test("product review entry point reuses the creation form and only targets an eligible item for that listing", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/api/v1/reviews/pending?*", (route) => route.fulfill({ json: { items: [
      { orderId: validMockReviewDetail.orderId, itemId: validMockReviewDetail.itemId, listingId: "0194eb8f-6666-7000-8000-000000000006" },
      { orderId: "0194eb8f-9999-7000-8000-000000000009", itemId: "0194eb8f-8888-7000-8000-000000000008", listingId: "another-listing" },
    ] } }));
    let payload: Record<string, unknown> | null = null;
    await page.route("**/api/v1/reviews", (route) => {
      payload = route.request().postDataJSON();
      return route.fulfill({ json: { reviewId: validMockReviewDetail.reviewId, version: 1 } });
    });
    await page.goto("/test-reviews");
    await page.locator("#btn-open-product-write").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Đánh giá thiết bị thuê", exact: true })).toBeVisible();
    const star = dialog.getByRole("radio", { name: "5 sao", exact: true });
    await star.focus();
    await star.press("ArrowLeft");
    await expect(dialog.getByRole("radio", { name: "4 sao", exact: true })).toBeChecked();
    const cancelBox = (await dialog.getByRole("button", { name: "Hủy", exact: true }).boundingBox())!;
    const submit = dialog.getByRole("button", { name: "Gửi đánh giá", exact: true });
    const submitBox = (await submit.boundingBox())!;
    expect(cancelBox.y - submitBox.y - submitBox.height).toBeGreaterThanOrEqual(7);
    await submit.click();
    await expect(dialog).toHaveCount(0);
    expect(payload).toMatchObject({ orderId: validMockReviewDetail.orderId, itemId: validMockReviewDetail.itemId, rating: 4 });
  });

  test("ReviewCreateDialog remains mounted and transitions order to REVIEWED upon submission", async ({
    page,
  }) => {
    await page.route("**/api/v1/reviews", async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            reviewId: "0194eb8f-3333-7000-8000-000000000003",
            version: 1,
          }),
          headers: {
            etag: '"1"',
          },
        });
      } else {
        await route.continue();
      }
    });

    await page.goto("/test-reviews");

    const openBtn = page.getByRole("button", { name: "Đánh giá", exact: true });
    await expect(openBtn).toBeVisible();
    await openBtn.click();

    const dialogTitle = page.getByRole("heading", { name: "Đánh giá thiết bị thuê" });
    await expect(dialogTitle).toBeVisible();

    const commentBox = page.getByPlaceholder("Chia sẻ về chất lượng thiết bị");
    await commentBox.fill("Thiết bị hoạt động rất bền bỉ.");

    const submitBtn = page.getByRole("button", { name: "Gửi đánh giá" });
    await submitBtn.click();

    const viewBtn = page.getByRole("button", { name: "Xem đánh giá" });
    await expect(viewBtn).toBeVisible();
  });

  test("Gallery performs finite retry on media access error without infinite loop", async ({
    page,
  }) => {
    let accessCalls = 0;

    await page.route("**/api/v1/reviews/*/media/*/access", async (route) => {
      accessCalls++;
      const url = route.request().url();
      const mediaId = url.split("/media/")[1]?.split("/access")[0] ?? "mock-media";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          mediaId,
          url: "https://mock-storage.test/broken-image.jpg",
          expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
        }),
      });
    });

    await page.route("https://mock-storage.test/broken-image.jpg", async (route) => {
      await route.abort("failed");
    });

    await page.goto("/test-reviews");
    await page.waitForTimeout(1500);

    expect(accessCalls).toBeLessThanOrEqual(4);
    const retryBtn = page.getByRole("button", { name: "Thử lại" }).first();
    await expect(retryBtn).toBeVisible();
  });

  test("Gallery video attributes match contract: controls, playsInline, preload=metadata, no autoplay", async ({
    page,
  }) => {
    await page.route("https://mock-storage.test/sample-video.mp4", async (route) => {
      await new Promise((r) => setTimeout(r, 5_000));
      await route.fulfill({
        status: 200,
        contentType: "video/mp4",
        body: Buffer.from([]),
      });
    });

    await page.route("**/api/v1/reviews/*/media/*/access", async (route) => {
      const url = route.request().url();
      const mediaId = url.split("/media/")[1]?.split("/access")[0] ?? "mock-media";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          mediaId,
          url: "https://mock-storage.test/sample-video.mp4",
          expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
        }),
      });
    });

    await page.goto("/test-reviews");

    const videoEl = page.locator("video").first();
    await expect(videoEl).toBeAttached({ timeout: 5000 });

    const hasControls = await videoEl.evaluate((v: HTMLVideoElement) => v.controls);
    const hasPlaysInline = await videoEl.evaluate((v: HTMLVideoElement) => v.playsInline);
    const preload = await videoEl.evaluate((v: HTMLVideoElement) => v.preload);
    const autoplay = await videoEl.evaluate((v: HTMLVideoElement) => v.autoplay);

    expect(hasControls).toBe(true);
    expect(hasPlaysInline).toBe(true);
    expect(preload).toBe("metadata");
    expect(autoplay).toBe(false);
  });

  test("Responsive layout at 320px, 768px, 1024px, 1440px", async ({ page }) => {
    await page.route("**/api/v1/reviews/*/media/*/access", async (route) => {
      const url = route.request().url();
      const mediaId = url.split("/media/")[1]?.split("/access")[0] ?? "mock-media";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          mediaId,
          url: "https://mock-storage.test/sample.jpg",
          expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
        }),
      });
    });

    const viewports = [
      { width: 320, height: 600 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1440, height: 900 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await page.goto("/test-reviews");
      const heading = page.getByRole("heading", { name: "Review Test Harness" });
      await expect(heading).toBeVisible();
    }
  });

  // ==========================================
  // REAL SUPPLIER FLOW & REFRESH TESTS
  // ==========================================

  test("supplier drawer hides review errors while awaiting confirmation, including the PAID alias", async ({ page }) => {
    const subOrderId = "0194eb8f-0000-7000-8000-000000000001";
    let status = "PAID";
    await page.route(`**/supplier/sub-orders/${subOrderId}*`, (route) => route.fulfill({
      json: {
        subOrderId,
        subOrderCode: "SO-SUPPLIER-01",
        orderCode: "ORD-ROOT-01",
        orderId: "0194eb8f-3333-7000-8000-000000000001",
        orderVersion: 1,
        status,
        currency: "VND",
        totalRentalAmount: 1000,
        totalDepositAmount: 2000,
        totalAmount: 3000,
        paidAt: "2026-11-17T00:00:00Z",
        createdAt: "2026-11-17T00:00:00Z",
        delivery: null,
        items: [{
          rentalItemId: "0194eb8f-1111-7000-8000-000000000001",
          equipmentListingId: "0194eb8f-2222-7000-8000-000000000001",
          name: "Máy phát điện xách tay Honda EU10i",
          status,
          quantity: 1,
          startDate: "2026-11-20T00:00:00Z",
          endDate: "2026-11-20T00:00:00Z",
          rentalDays: 1,
          dailyRate: 1000,
          depositPerUnit: 2000,
          rentalAmount: 1000,
          depositAmount: 2000,
          supplierConfirmationDeadline: null,
          supplierDecisionAt: null,
          pickupLocation: null,
          reviewStatus: null,
        }],
      },
    }));
    await page.goto("/test-reviews");
    await page.locator("#btn-open-supplier-drawer").click();
    const drawer = page.getByRole("dialog", { name: "Chi tiết đơn thuê của tổ chức" });
    await drawer.getByRole("tab", { name: /Thiết bị & Bàn giao/ }).click();
    const item = drawer.getByRole("article");
    for (const value of ["PAID", "PENDING_SUPPLIER_CONFIRMATION", "COMPLETED"]) {
      if (value !== status) {
        status = value;
        await drawer.getByRole("button", { name: "Tải lại", exact: true }).click();
      }
      if (value !== "COMPLETED") {
        await expect(drawer.getByRole("heading", { name: "Chưa có thông tin bàn giao", exact: true })).toBeVisible();
        await expect(item).toHaveCount(0);
      } else {
        await expect(item).toHaveCount(1);
      }
      await expect(item.getByRole("button", { name: "Đánh giá", exact: true })).toHaveCount(0);
      await expect(item.getByText("Chưa tải được trạng thái đánh giá", { exact: true })).toHaveCount(value === "COMPLETED" ? 1 : 0);
    }
  });

  test("Supplier flow: background refresh does not unmount dialog, does not abort upload, and keeps files intact", async ({
    page,
  }) => {
    const subOrderId = "0194eb8f-0000-7000-8000-000000000001";
    const itemId = "0194eb8f-1111-7000-8000-000000000001";
    const listingId = "0194eb8f-2222-7000-8000-000000000001";
    const rootOrderId = "0194eb8f-3333-7000-8000-000000000001";
    let orderRefreshCount = 0;

    const baseOrder = {
      subOrderId,
      subOrderCode: "SO-SUPPLIER-01",
      orderCode: "ORD-ROOT-01",
      status: "COMPLETED",
      currency: "VND",
      totalRentalAmount: 5000000,
      totalDepositAmount: 2000000,
      totalAmount: 7000000,
      paidAt: "2026-11-01T00:00:00Z",
      createdAt: "2026-11-01T00:00:00Z",
      itemCount: 1,
      orderId: rootOrderId,
      orderVersion: 1,
      delivery: null,
      items: [
        {
          rentalItemId: itemId,
          equipmentListingId: listingId,
          name: "Xe nâng Heli 3 tấn",
          status: "COMPLETED",
          quantity: 1,
          startDate: "2026-11-01T00:00:00Z",
          endDate: "2026-11-05T00:00:00Z",
          rentalDays: 4,
          dailyRate: 1250000,
          depositPerUnit: 2000000,
          rentalAmount: 5000000,
          depositAmount: 2000000,
          supplierConfirmationDeadline: null,
          supplierDecisionAt: null,
          pickupLocation: "Hà Nội",
          units: [],
          handover: null,
          returnRequests: [],
          settlement: null,
          reviewStatus: {
            state: "AVAILABLE",
            reviewId: null,
            deadlineAt: "2026-12-01T00:00:00Z",
          },
        },
      ],
    };

    // Route for supplier sub-order fetch (matches /api/backend/api/v1/rental/supplier/sub-orders/...)
    await page.route(`**/supplier/sub-orders/${subOrderId}*`, async (route) => {
      orderRefreshCount++;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(baseOrder),
      });
    });

    // Intercept review create
    await page.route("**/api/v1/reviews", async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            reviewId: "0194eb8f-4444-7000-8000-000000000001",
            version: 1,
          }),
          headers: { etag: '"1"' },
        });
      } else {
        await route.continue();
      }
    });

    // Hold upload with a Promise so we can test background refresh while upload is in-flight
    let resolveUpload: (val: unknown) => void = () => {};
    const uploadPromise = new Promise((resolve) => {
      resolveUpload = resolve;
    });

    let uploadRequestStarted = false;
    let uploadAborted = false;

    await page.route("**/api/v1/media/uploads", async (route) => {
      uploadRequestStarted = true;
      try {
        await uploadPromise;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify([
            {
              index: 0,
              media: {
                mediaId: "0194eb8f-5555-7000-8000-000000000001",
                contentType: "image/png",
                status: "READY",
              },
            },
          ]),
        });
      } catch {
        uploadAborted = true;
      }
    });

    // Intercept attach
    await page.route("**/api/v1/reviews/*/media", async (route) => {
      if (route.request().method() === "POST") {
        const postData = route.request().postDataJSON() || {};
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            mediaId: postData.mediaId || "0194eb8f-5555-7000-8000-000000000001",
            mediaType: postData.mediaType || "image/png",
            version: 2,
          }),
          headers: { etag: '"2"' },
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify([]),
        });
      }
    });

    await page.goto("/test-reviews");

    // Open supplier drawer
    await page.locator("#btn-open-supplier-drawer").click();

    // Switch to tab 2 ("Thiết bị & Bàn giao")
    const itemsTab = page.getByRole("tab", { name: /Thiết bị & Bàn giao/ });
    await expect(itemsTab).toBeVisible();
    await itemsTab.click();

    // The item is rendered with "Đánh giá" button
    const reviewBtn = page.getByRole("button", { name: "Đánh giá", exact: true });
    await expect(reviewBtn).toBeVisible();
    await reviewBtn.click();

    // Verify dialog is open
    const dialogTitle = page.getByRole("heading", { name: "Đánh giá thiết bị thuê" });
    await expect(dialogTitle).toBeVisible();

    // Attach image file (file input inside ReviewCreateDialog)
    const fileInput = page.getByTestId("review-create-file-input");
    await fileInput.setInputFiles([
      {
        name: "forklift.png",
        mimeType: "image/png",
        buffer: sampleImageBuffer,
      },
    ]);

    await expect(page.getByText("forklift.png")).toBeVisible();
    await expect(page.getByText("Chờ tải")).toBeVisible();

    // Submit review: POST /reviews will succeed, then upload will start and hang on uploadPromise
    const submitBtn = page.getByRole("button", { name: "Gửi đánh giá" });
    await submitBtn.click();

    // Wait until upload request has started
    await expect.poll(() => uploadRequestStarted).toBe(true);

    // Verify dialog displays created confirmation and uploading indicator
    await expect(page.getByText("Đánh giá đã được lưu thành công!")).toBeVisible();
    await expect(page.getByText("Đang tải lên...")).toBeVisible();

    // Verify background order refresh occurred while upload is in progress!
    // ReviewCreateDialog automatically called onRefresh() after createReview succeeded.
    await expect.poll(() => orderRefreshCount).toBeGreaterThanOrEqual(2);

    // Assert: Dialog is STILL OPEN! Upload request was NOT aborted!
    await expect(dialogTitle).toBeVisible();
    expect(uploadAborted).toBe(false);
    await expect(page.getByText("forklift.png")).toBeVisible();

    // Now let upload resolve and complete
    resolveUpload(true);

    // Wait for attach to complete and dialog to close
    await expect(dialogTitle).not.toBeVisible();
  });

  // ==========================================
  // VIEW SCREEN & RECOVERY TESTS
  // ==========================================

  test("View dialog: upload succeeds, attach fails with 412, reconcile shows unattached -> retry reuses mediaId without second upload", async ({
    page,
  }) => {
    const reviewId = "0194eb8f-3333-7000-8000-000000000003";
    let uploadCount = 0;
    let attachCount = 0;
    let reconcileDetailCount = 0;

    await page.route(`**/api/v1/reviews/${reviewId}`, async (route) => {
      reconcileDetailCount++;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ...validMockReviewDetail,
          version: reconcileDetailCount,
        }),
        headers: { etag: `"v${reconcileDetailCount}"` },
      });
    });

    await page.route(`**/api/v1/reviews/${reviewId}/media`, async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(
            attachCount >= 2
              ? [
                  {
                    mediaId: "0194eb8f-7777-7000-8000-000000000007",
                    mediaType: "image/png",
                    version: 1,
                  },
                ]
              : [],
          ),
        });
      } else if (route.request().method() === "POST") {
        attachCount++;
        if (attachCount === 1) {
          // First attach fails with 412 Precondition Failed
          await route.fulfill({
            status: 412,
            contentType: "application/json",
            body: JSON.stringify({ message: "Precondition failed" }),
          });
        } else {
          // Second attach (on retry) succeeds
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ version: 2 }),
            headers: { etag: '"v99"' },
          });
        }
      }
    });

    await page.route("**/api/v1/media/uploads", async (route) => {
      uploadCount++;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          {
            index: 0,
            media: {
              mediaId: "0194eb8f-7777-7000-8000-000000000007",
              contentType: "image/png",
              status: "READY",
            },
          },
        ]),
      });
    });

    await page.goto("/test-reviews");

    // Open view dialog
    await page.locator("#btn-open-view-dialog").click();
    await expect(page.getByRole("heading", { name: "Chi tiết đánh giá" })).toBeVisible();

    // Add new file in view dialog
    const fileInput = page.getByTestId("review-view-file-input");
    await fileInput.setInputFiles([
      {
        name: "test-device.png",
        mimeType: "image/png",
        buffer: sampleImageBuffer,
      },
    ]);

    // First attempt will upload successfully, then attach will fail with 412, and reconcile runs
    await expect(page.getByText("test-device.png")).toBeVisible();
    await expect(page.getByText("Lỗi đính kèm")).toBeVisible();
    expect(uploadCount).toBe(1);
    expect(attachCount).toBe(1);

    // Click "Thử lại và tiếp tục"
    const retryBtn = page.getByRole("button", { name: "Thử lại và tiếp tục" });
    await expect(retryBtn).toBeVisible();
    await retryBtn.click();

    // Verify retry succeeds without issuing a second upload request
    await expect.poll(() => attachCount).toBe(2);
    expect(uploadCount).toBe(1); // STILL 1! No second upload!
  });

  test("View dialog: adding invalid file displays validationError and does not ignore it", async ({
    page,
  }) => {
    const reviewId = "0194eb8f-3333-7000-8000-000000000003";

    await page.route(`**/api/v1/reviews/${reviewId}`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(validMockReviewDetail),
        headers: { etag: '"1"' },
      });
    });

    await page.route(`**/api/v1/reviews/${reviewId}/media`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([]),
      });
    });

    await page.goto("/test-reviews");

    await page.locator("#btn-open-view-dialog").click();
    await expect(page.getByRole("heading", { name: "Chi tiết đánh giá" })).toBeVisible();

    // Select unsupported file type (.pdf or .txt)
    const fileInput = page.getByTestId("review-view-file-input");
    await fileInput.setInputFiles([
      {
        name: "document.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("hello text"),
      },
    ]);

    // Assert validation error is visible on UI
    await expect(
      page.getByText('Tệp "document.txt" không hợp lệ. Chỉ chấp nhận ảnh (JPEG, PNG, WebP) hoặc video (MP4, WebM).'),
    ).toBeVisible();
  });

  test("View dialog: gallery reload failure after attach success does not fail attachment or re-upload", async ({
    page,
  }) => {
    const reviewId = "0194eb8f-3333-7000-8000-000000000003";
    let mediaGetCount = 0;

    await page.route(`**/api/v1/reviews/${reviewId}`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(validMockReviewDetail),
        headers: { etag: '"1"' },
      });
    });

    await page.route(`**/api/v1/reviews/${reviewId}/media`, async (route) => {
      if (route.request().method() === "GET") {
        mediaGetCount++;
        if (mediaGetCount === 1) {
          // Initial load succeeds
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify([]),
          });
        } else {
          // Subsequent gallery refresh fails with 500
          await route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({ message: "Failed to reload gallery" }),
          });
        }
      } else {
        // Attach POST succeeds
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ version: 2 }),
          headers: { etag: '"2"' },
        });
      }
    });

    await page.route("**/api/v1/media/uploads", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          {
            index: 0,
            media: {
              mediaId: "0194eb8f-7777-7000-8000-000000000007",
              contentType: "image/png",
              status: "READY",
            },
          },
        ]),
      });
    });

    await page.goto("/test-reviews");
    await page.locator("#btn-open-view-dialog").click();
    await expect(page.getByRole("heading", { name: "Chi tiết đánh giá" })).toBeVisible();

    const fileInput = page.getByTestId("review-view-file-input");
    await fileInput.setInputFiles([
      {
        name: "sample.png",
        mimeType: "image/png",
        buffer: sampleImageBuffer,
      },
    ]);

    // Verify separate refresh error message is displayed
    await expect(
      page.getByText("Tệp đã được tải lên nhưng chưa thể làm mới danh sách hiển thị. Nhấn để thử lại."),
    ).toBeVisible();

    // Verify the item is not marked as failed attachment
    await expect(page.getByText("Đính kèm tệp mới thất bại.")).not.toBeVisible();
  });

  // ==========================================
  // MULTI-FILE QUEUE TESTS
  // ==========================================

  test("Multi-file queue: select 3 files, first fails -> 2 remain pending, retry continues queue in order", async ({
    page,
  }) => {
    let uploadIndex = 0;
    const uploadedNames: string[] = [];
    const uploadKeys: string[] = [];

    await page.route("**/api/v1/reviews", async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            reviewId: "0194eb8f-4444-7000-8000-000000000001",
            version: 1,
          }),
          headers: { etag: '"1"' },
        });
      }
    });

    await page.route("**/api/v1/media/uploads", async (route) => {
      uploadIndex++;
      uploadKeys.push(route.request().headers()["idempotency-key"]);
      const current = uploadIndex;
      if (current === 1) {
        // First upload fails
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ message: "Upload service temporary failure" }),
        });
      } else {
        // Subsequent uploads succeed
        const mediaId = `0194eb8f-5555-7000-8000-00000000000${current}`;
        uploadedNames.push(mediaId);
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify([
            {
              index: 0,
              media: {
                mediaId,
                contentType: "image/png",
                status: "READY",
              },
            },
          ]),
        });
      }
    });

    await page.route("**/api/v1/reviews/*/media", async (route) => {
      if (route.request().method() === "POST") {
        const postData = route.request().postDataJSON() || {};
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            mediaId: postData.mediaId || "0194eb8f-5555-7000-8000-000000000001",
            mediaType: postData.mediaType || "image/png",
            version: uploadIndex + 1,
          }),
          headers: { etag: `"v${uploadIndex + 1}"` },
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify([]),
        });
      }
    });

    await page.goto("/test-reviews");

    // Open review create dialog
    const openBtn = page.getByRole("button", { name: "Đánh giá", exact: true });
    await openBtn.click();

    // Select 3 files
    const fileInput = page.getByTestId("review-create-file-input");
    await fileInput.setInputFiles([
      { name: "file1.png", mimeType: "image/png", buffer: sampleImageBuffer },
      { name: "file2.png", mimeType: "image/png", buffer: sampleImageBuffer },
      { name: "file3.png", mimeType: "image/png", buffer: sampleImageBuffer },
    ]);

    await expect(page.getByText("file1.png")).toBeVisible();
    await expect(page.getByText("file2.png")).toBeVisible();
    await expect(page.getByText("file3.png")).toBeVisible();

    // Click "Gửi đánh giá"
    const submitBtn = page.getByRole("button", { name: "Gửi đánh giá" });
    await submitBtn.click();

    // File 1 fails, so file 2 and file 3 must stay "Chờ tải"
    await expect(page.getByText("Tải tệp thất bại")).toBeVisible();
    const pendingBadges = page.getByText("Chờ tải");
    await expect(pendingBadges).toHaveCount(2);

    // Now click "Thử lại và tiếp tục" on file 1
    const retryBtn = page.getByRole("button", { name: "Thử lại và tiếp tục" });
    await retryBtn.click();

    // All 3 files now succeed in order, and dialog closes
    await expect(page.getByRole("heading", { name: "Đánh giá thiết bị thuê" })).not.toBeVisible();
    expect(uploadKeys[1]).toBe(uploadKeys[0]);
    expect(uploadedNames).toHaveLength(3);
  });

  test("Multi-file queue: remove failed file, then resume remaining pending files successfully", async ({
    page,
  }) => {
    let uploadAttempts = 0;

    await page.route("**/api/v1/reviews", async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            reviewId: "0194eb8f-4444-7000-8000-000000000001",
            version: 1,
          }),
          headers: { etag: '"1"' },
        });
      }
    });

    await page.route("**/api/v1/media/uploads", async (route) => {
      uploadAttempts++;
      if (uploadAttempts === 1) {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ message: "Upload failed" }),
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify([
            {
              index: 0,
              media: {
                mediaId: `0194eb8f-5555-7000-8000-00000000000${uploadAttempts}`,
                contentType: "image/png",
                status: "READY",
              },
            },
          ]),
        });
      }
    });

    await page.route("**/api/v1/reviews/*/media", async (route) => {
      if (route.request().method() === "POST") {
        const postData = route.request().postDataJSON() || {};
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            mediaId: postData.mediaId || "0194eb8f-5555-7000-8000-000000000001",
            mediaType: postData.mediaType || "image/png",
            version: uploadAttempts + 1,
          }),
          headers: { etag: `"v${uploadAttempts + 1}"` },
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify([]),
        });
      }
    });

    await page.goto("/test-reviews");
    const openBtn = page.getByRole("button", { name: "Đánh giá", exact: true });
    await openBtn.click();

    const fileInput = page.getByTestId("review-create-file-input");
    await fileInput.setInputFiles([
      { name: "failing.png", mimeType: "image/png", buffer: sampleImageBuffer },
      { name: "success.png", mimeType: "image/png", buffer: sampleImageBuffer },
    ]);

    const submitBtn = page.getByRole("button", { name: "Gửi đánh giá" });
    await submitBtn.click();

    await expect(page.getByText("failing.png")).toBeVisible();
    await expect(page.getByText("Tải tệp thất bại")).toBeVisible();
    await expect(page.getByText("success.png")).toBeVisible();
    await expect(page.getByText("Chờ tải")).toBeVisible();

    // Remove the failing file specifically using its row button
    const failingRow = page.locator('[data-file-row="failing.png"]');
    const deleteBtn = failingRow.getByRole("button", { name: "Xóa tệp này" });
    await deleteBtn.click();

    await expect(page.getByText("failing.png")).not.toBeVisible();

    // Click "Tiếp tục tải tệp" for remaining file
    const continueBtn = page.getByRole("button", { name: "Tiếp tục tải tệp" });
    await continueBtn.click();

    // Dialog finishes and closes
    await expect(page.getByRole("heading", { name: "Đánh giá thiết bị thuê" })).not.toBeVisible();
  });
});
