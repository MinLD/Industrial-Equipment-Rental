import assert from "node:assert/strict";
import test from "node:test";
import {
  attachReviewMedia,
  getListingReviewSummaries,
  invalidateReviewSummaryCache,
  submitReviewWithMedia,
  updateReviewWithMedia,
} from "../src/services/review-service.ts";

const reviewId = "123e4567-e89b-12d3-a456-426614174000";
const media = [
  { mediaId: "123e4567-e89b-12d3-a456-426614174001", mediaType: "image/jpeg" },
  { mediaId: "123e4567-e89b-12d3-a456-426614174002", mediaType: "image/webp" },
];
const mediaError = "Chỉ chấp nhận đính kèm tệp hình ảnh vào đánh giá.";
const problem = () => Response.json({ title: "INVALID_MEDIA_TYPE", detail: mediaError }, { status: 400 });

async function withMockFetch(handler, run) {
  const original = globalThis.fetch;
  globalThis.fetch = handler;
  try {
    await run();
  } finally {
    globalThis.fetch = original;
  }
}

async function withRatingsFetch(handler, run) {
  const original = process.env.NEXT_PUBLIC_API_URL;
  process.env.NEXT_PUBLIC_API_URL = "https://api.example.test";
  try {
    await withMockFetch(handler, run);
  } finally {
    if (original === undefined) delete process.env.NEXT_PUBLIC_API_URL;
    else process.env.NEXT_PUBLIC_API_URL = original;
  }
}

test("listing ratings batch unique IDs and fetch only new IDs on the next page", async () => {
  invalidateReviewSummaryCache();
  const requests = [];
  await withRatingsFetch(async (url, init) => {
    assert.equal(url, "https://api.example.test/api/v1/reviews/summaries");
    assert.equal(init.method, "POST");
    const { listingIds } = JSON.parse(init.body);
    requests.push(listingIds);
    return Response.json(listingIds.map((targetId) => ({ targetId, reviewCount: 2 })));
  }, async () => {
    const first = await getListingReviewSummaries([reviewId, media[0].mediaId, reviewId]);
    assert.equal(first.size, 2);
    const next = await getListingReviewSummaries([reviewId, media[1].mediaId]);
    assert.equal(next.get(reviewId).reviewCount, 2);
    assert.deepEqual(requests, [[reviewId, media[0].mediaId], [media[1].mediaId]]);
  });
});

test("a failed listing ratings batch can retry without individual requests", async () => {
  invalidateReviewSummaryCache();
  let calls = 0;
  await withRatingsFetch(async (_url, init) => {
    assert.equal(init.method, "POST");
    calls++;
    return calls === 1 ? new Response(null, { status: 503 }) : Response.json([{ targetId: reviewId, reviewCount: 1 }]);
  }, async () => {
    assert.equal((await getListingReviewSummaries([reviewId])).size, 0);
    assert.equal((await getListingReviewSummaries([reviewId])).get(reviewId).reviewCount, 1);
    assert.equal(calls, 2);
  });
});

test("attachReviewMedia sends the upload MIME type and current strong ETag", async () => {
  await withMockFetch(async (url, init) => {
    assert.equal(url, `/api/backend/api/v1/reviews/${reviewId}/media`);
    assert.equal(init.method, "POST");
    assert.equal(init.headers.get("If-Match"), '"4"');
    assert.deepEqual(JSON.parse(init.body), { mediaId: media[1].mediaId, mediaType: "image/webp" });
    return Response.json({}, { status: 201 });
  }, async () => {
    assert.deepEqual(await attachReviewMedia(reviewId, media[1].mediaId, '"4"', "image/webp"), { etag: '"5"' });
  });
});

test("legacy IMAGE and non-image content types cannot be sent as image MIME types", async () => {
  await withMockFetch(async () => {
    assert.fail("invalid content types must be rejected before sending a request");
  }, async () => {
    for (const contentType of ["IMAGE", "application/pdf", "image/"]) {
      await assert.rejects(attachReviewMedia(reviewId, media[0].mediaId, '"1"', contentType), { message: mediaError });
    }
  });
});

test("missing MIME metadata is left null for backend verification instead of fabricated IMAGE", async () => {
  await withMockFetch(async (_url, init) => {
    assert.equal(JSON.parse(init.body).mediaType, null);
    return Response.json({}, { status: 201 });
  }, async () => {
    await attachReviewMedia(reviewId, media[0].mediaId, '"1"');
  });
});

test("creating a review attaches actual MIME types sequentially with updated ETags", async () => {
  const calls = [];
  await withMockFetch(async (url, init) => {
    calls.push({ url, init });
    if (url === "/api/backend/api/v1/reviews") {
      assert.equal(JSON.parse(init.body).comment, "Nhận xét");
      return Response.json({ reviewId, version: 1 }, { status: 201 });
    }
    const index = calls.length - 2;
    assert.deepEqual(JSON.parse(init.body), media[index]);
    assert.equal(init.headers.get("If-Match"), `"${index + 1}"`);
    return Response.json({}, { status: 201 });
  }, async () => {
    const result = await submitReviewWithMedia({ orderId: "order", itemId: "item", rating: 5, comment: " Nhận xét ", media });
    assert.deepEqual(result, { reviewId, etag: '"3"' });
    assert.equal(calls.length, 3);
  });
});

test("creation reports partial media failure without retrying creation or later attachments", async () => {
  const calls = [];
  await withMockFetch(async (url) => {
    calls.push(url);
    return calls.length === 1
      ? Response.json({ reviewId, version: 1 }, { status: 201 })
      : problem();
  }, async () => {
    const result = await submitReviewWithMedia({ orderId: "order", itemId: "item", rating: 5, media });
    assert.deepEqual(result, { reviewId, etag: '"1"', mediaError });
    assert.deepEqual(calls, ["/api/backend/api/v1/reviews", `/api/backend/api/v1/reviews/${reviewId}/media`]);
  });
});

test("editing reports attachment failure after saved content and removal, retaining the latest version", async () => {
  const methods = [];
  await withMockFetch(async (_url, init) => {
    methods.push(init.method);
    if (init.method === "PUT") return Response.json({}, { headers: { ETag: '"8"' } });
    if (init.method === "DELETE") {
      assert.equal(init.headers.get("If-Match"), '"8"');
      return new Response(null, { status: 204 });
    }
    assert.equal(init.headers.get("If-Match"), '"9"');
    assert.deepEqual(JSON.parse(init.body), media[0]);
    return problem();
  }, async () => {
    const result = await updateReviewWithMedia({ reviewId, rating: 5, etag: '"7"', removedMediaIds: ["old-media"], addedMedia: media });
    assert.deepEqual(result, { reviewId, etag: '"9"', mediaError });
    assert.deepEqual(methods, ["PUT", "DELETE", "POST"]);
  });
});

test("failed removal stops the media sequence and returns a visible partial failure", async () => {
  const methods = [];
  await withMockFetch(async (_url, init) => {
    methods.push(init.method);
    return init.method === "PUT" ? Response.json({}, { headers: { ETag: '"2"' } }) : problem();
  }, async () => {
    const result = await updateReviewWithMedia({ reviewId, rating: 5, etag: '"1"', removedMediaIds: ["old-media"], addedMedia: media });
    assert.equal(result.mediaError, mediaError);
    assert.deepEqual(methods, ["PUT", "DELETE"]);
  });
});

test("failed content save rejects instead of claiming the review was saved", async () => {
  let calls = 0;
  await withMockFetch(async () => {
    calls++;
    return problem();
  }, async () => {
    await assert.rejects(updateReviewWithMedia({ reviewId, rating: 5, etag: '"1"', addedMedia: media }), { message: mediaError });
    assert.equal(calls, 1);
  });
});

test("changing only photos skips the content edit window and uses the loaded ETag", async () => {
  const methods = [];
  await withMockFetch(async (_url, init) => {
    methods.push(init.method);
    assert.equal(init.headers.get("If-Match"), '"7"');
    assert.deepEqual(JSON.parse(init.body), media[0]);
    return Response.json({}, { status: 201, headers: { ETag: '"8"' } });
  }, async () => {
    const result = await updateReviewWithMedia({
      reviewId, rating: 5, comment: "Đánh giá cũ", etag: '"7"',
      updateContent: false, addedMedia: [media[0]],
    });
    assert.deepEqual(methods, ["POST"]);
    assert.deepEqual(result, { reviewId, etag: '"8"' });
  });
});
