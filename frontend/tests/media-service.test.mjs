import assert from "node:assert/strict";
import test from "node:test";
import { MediaUploadError, uploadMediaFile } from "../src/services/media-service.ts";

const file = new File(["prepared image bytes"], "photo.png", { type: "image/png" });
const mediaId = "0194eb8f-7777-7000-8000-000000000007";

async function withFetch(handler, run) {
  const previous = globalThis.fetch;
  globalThis.fetch = handler;
  try { await run(); } finally { globalThis.fetch = previous; }
}

test("upload preserves the supplied idempotency key and prepared file bytes", async () => {
  await withFetch(async (url, init) => {
    assert.equal(url, "/api/backend/api/v1/media/uploads");
    assert.equal(init.headers.get("Idempotency-Key"), "stable-upload-key");
    assert.equal(await init.body.get("Files").text(), await file.text());
    return Response.json([{ index: 0, media: { mediaId, contentType: file.type, originalFileName: file.name, status: "Ready" }, error: null }]);
  }, async () => {
    assert.equal((await uploadMediaFile(file, { idempotencyKey: "stable-upload-key", skipCompression: true })).mediaId, mediaId);
  });
});

test("HTTP 200 per-file upload failures retain the server code for safe recovery", async () => {
  await withFetch(async () => Response.json([{
    index: 0, fileName: file.name, media: null,
    error: { code: "UploadNotRetryable", message: "Lần tải trước đã hết hạn hoặc bị từ chối." },
  }]), async () => {
    await assert.rejects(uploadMediaFile(file, { skipCompression: true }), (error) => {
      assert.ok(error instanceof MediaUploadError);
      assert.equal(error.code, "UploadNotRetryable");
      assert.equal(error.fileName, file.name);
      assert.equal(error.index, 0);
      return true;
    });
  });
});

test("an ambiguous network failure is surfaced without automatically issuing a new upload", async () => {
  let requests = 0;
  await withFetch(async () => {
    requests++;
    throw new TypeError("fetch failed");
  }, async () => {
    await assert.rejects(uploadMediaFile(file, { skipCompression: true }), /fetch failed/);
    assert.equal(requests, 1);
  });
});
