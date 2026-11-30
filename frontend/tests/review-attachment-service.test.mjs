import assert from "node:assert/strict";
import test from "node:test";
import { attachReviewMedia, createReview, detachReviewMedia, getReviewDetail, getReviewMedia } from "../src/services/review-attachment-service.ts";

const reviewId = "0194eb8f-3333-7000-8000-000000000003";
const mediaId = "0194eb8f-7777-7000-8000-000000000007";
const item = { mediaId, mediaType: "image/png" };
const detail = {
  reviewId,
  orderId: "0194eb8f-1111-7000-8000-000000000001",
  itemId: "0194eb8f-2222-7000-8000-000000000002",
  authorId: "0194eb8f-4444-7000-8000-000000000004",
  subjectId: "0194eb8f-5555-7000-8000-000000000005",
  direction: "renter_to_supplier_listing", rating: 5,
  authorState: "Active", moderationState: "Visible", version: 8,
  createdAt: "2026-11-11T00:00:00Z",
};

async function withFetch(handler, run) {
  const original = globalThis.fetch;
  globalThis.fetch = handler;
  try { await run(); } finally { globalThis.fetch = original; }
}

test("media are loaded from the dedicated endpoint even when review DTO has no media field", async () => {
  await withFetch(async (url, init) => {
    assert.equal(url, `/api/backend/api/v1/reviews/${reviewId}/media`);
    assert.equal(init.method, undefined);
    return Response.json([item]);
  }, async () => assert.deepEqual(await getReviewMedia(reviewId), [item]));
});

test("attach recovers the server ETag when mutation omits both ETag and version", async () => {
  const requests = [];
  await withFetch(async (url, init) => {
    requests.push({ url, method: init.method });
    return init.method === "POST" ? Response.json(item, { status: 201 }) : Response.json(detail);
  }, async () => {
    assert.equal((await attachReviewMedia(reviewId, mediaId, "7", "image/png")).newEtag, '"8"');
    assert.equal(requests.length, 2);
    assert.equal(requests[1].url, `/api/backend/api/v1/reviews/${reviewId}`);
  });
});

test("detach recovers the server ETag after a bodyless response without ETag", async () => {
  await withFetch(async (_url, init) => init.method === "DELETE"
    ? new Response(null, { status: 204 }) : Response.json(detail), async () => {
    assert.equal((await detachReviewMedia(reviewId, mediaId, "7")).newEtag, '"8"');
  });
});

test("attach uses version returned by the current backend without extra detail fetch", async () => {
  let calls = 0;
  await withFetch(async () => {
    calls++;
    return Response.json({ ...item, version: 8 }, { status: 201 });
  }, async () => {
    assert.equal((await attachReviewMedia(reviewId, mediaId, "7", "image/png")).newEtag, '"8"');
    assert.equal(calls, 1);
  });
});

test("detail ignores an opaque HTTP ETag and uses the actual review version", async () => {
  await withFetch(async () => Response.json(detail, { headers: { ETag: 'W/"gateway-hash-99"' } }), async () => {
    assert.equal((await getReviewDetail(reviewId)).etag, '"8"');
  });
});

test("create reloads the review when the response has no usable version", async () => {
  const methods = [];
  await withFetch(async (_url, init) => {
    methods.push(init.method ?? "GET");
    return init.method === "POST"
      ? Response.json({ reviewId }, { headers: { ETag: '"opaque99"' } })
      : Response.json(detail);
  }, async () => {
    const result = await createReview({ orderId: detail.orderId, itemId: detail.itemId, rating: 5 }, "create-once");
    assert.equal(result.etag, '"8"');
    assert.equal(result.version, 8);
    assert.deepEqual(methods, ["POST", "GET"]);
  });
});

test("attach reloads an invalid input ETag instead of sending an invalid If-Match or guessing version 1", async () => {
  const methods = [];
  await withFetch(async (_url, init) => {
    methods.push(init.method ?? "GET");
    if (init.method !== "POST") return Response.json(detail);
    assert.equal(init.headers.get("If-Match"), '"8"');
    return Response.json({ ...item, version: 9 }, { headers: { ETag: '"v99"' } });
  }, async () => {
    assert.equal((await attachReviewMedia(reviewId, mediaId, '"v7"', "image/png")).newEtag, '"9"');
    assert.deepEqual(methods, ["GET", "POST"]);
  });
});

test("detach normalizes a weak ETag and reloads after an unusable response ETag", async () => {
  const methods = [];
  await withFetch(async (_url, init) => {
    methods.push(init.method ?? "GET");
    if (init.method === "DELETE") {
      assert.equal(init.headers.get("If-Match"), '"7"');
      return new Response(null, { status: 204, headers: { ETag: '"v8"' } });
    }
    return Response.json(detail);
  }, async () => {
    assert.equal((await detachReviewMedia(reviewId, mediaId, 'w/"7"')).newEtag, '"8"');
    assert.deepEqual(methods, ["DELETE", "GET"]);
  });
});

test("the next attachment uses the fetched current version when the previous mutation omitted its version", async () => {
  let posts = 0;
  await withFetch(async (_url, init) => {
    if (init.method !== "POST") return Response.json({ ...detail, version: 10 });
    posts++;
    assert.equal(init.headers.get("If-Match"), posts === 1 ? '"7"' : '"10"');
    return posts === 1
      ? Response.json(item, { headers: { ETag: '"opaque99"' } })
      : Response.json({ ...item, version: 11 });
  }, async () => {
    const first = await attachReviewMedia(reviewId, mediaId, '"7"', "image/png");
    assert.equal(first.newEtag, '"10"');
    const second = await attachReviewMedia(reviewId, mediaId, first.newEtag, "image/png");
    assert.equal(second.newEtag, '"11"');
  });
});

test("no media mutation is sent when the current review version cannot be verified", async () => {
  let calls = 0;
  await withFetch(async (_url, init) => {
    calls++;
    assert.equal(init.method, undefined);
    return Response.json({ ...detail, version: -1 }, { headers: { ETag: '"unknown"' } });
  }, async () => {
    await assert.rejects(attachReviewMedia(reviewId, mediaId, "", "image/png"), /Không xác định được phiên bản đánh giá/);
    assert.equal(calls, 1);
  });
});
