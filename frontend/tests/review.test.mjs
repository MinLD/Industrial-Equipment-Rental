import assert from "node:assert/strict";
import test from "node:test";
import {
  formatReviewEtag,
  getReviewId,
  getReviewMediaList,
  getReviewMediaPreviewUrl,
  incrementReviewEtag,
  normalizeReviewItem,
  parseReviewEtag,
} from "../src/utils/review.ts";

test("formatReviewEtag normalizes raw integers, quoted integers, and weak ETags into quoted integer versions", () => {
  assert.equal(formatReviewEtag('"1"'), '"1"');
  assert.equal(formatReviewEtag("1"), '"1"');
  assert.equal(formatReviewEtag('W/"2"'), '"2"');
  assert.equal(formatReviewEtag('w/"15"'), '"15"');
  assert.equal(formatReviewEtag(null, 3), '"3"');
  assert.equal(formatReviewEtag(undefined, undefined), '"1"');
  assert.equal(formatReviewEtag("", 0), '"0"');
});

test("review versions reject opaque or malformed ETags and fall back to the actual body version", () => {
  for (const raw of ['"v7"', '"hash-7-abcd"', '"7", "8"', '*', '-7', '7.5', '', null]) {
    assert.equal(parseReviewEtag(raw), null);
    assert.equal(parseReviewEtag(raw, 8), '"8"');
  }
  assert.equal(parseReviewEtag(' W/"7" '), '"7"');
  assert.equal(parseReviewEtag('w/"7"'), '"7"');
  assert.equal(parseReviewEtag(0), '"0"');
  assert.equal(parseReviewEtag('"0"'), '"0"');
  assert.equal(parseReviewEtag(-1), null);
  assert.equal(parseReviewEtag(1.5), null);
  assert.equal(parseReviewEtag(undefined, NaN), null);
});

const mediaId = "123e4567-e89b-12d3-a456-426614174000";

test("review media IDs remain references until ReviewService grants access", () => {
  for (const media of [[mediaId], [{ mediaId }]]) {
    assert.deepEqual(getReviewMediaList({ rating: 5, media }), [
      { mediaId, previewUrl: "" },
    ]);
  }
});

test("generic media content URLs are never used to display attached review media", () => {
  for (const prefix of ["", "https://dev-api.lazyops.cloud"]) {
    const url = `${prefix}/api/v1/media/${mediaId}/content?variant=thumbnail`;
    assert.equal(getReviewMediaPreviewUrl(url), "");
    assert.deepEqual(getReviewMediaList({ rating: 5, media: [{ mediaId, url }] }), [
      { mediaId, previewUrl: "" },
    ]);
    assert.deepEqual(getReviewMediaList({ rating: 5, media: [url] }), [
      { mediaId, previewUrl: "" },
    ]);
  }
});

test("signed preview URLs are preserved without changing signature parameters", () => {
  const url = "https://storage.example/review/image.png?X-Amz-Signature=a%2Fb&X-Amz-Expires=60";
  assert.equal(getReviewMediaPreviewUrl(url), url);
  assert.deepEqual(getReviewMediaList({ rating: 5, media: [url], mediaUrls: [url] }), [
    { mediaId: "", previewUrl: url },
  ]);
});

test("content URLs explicitly authorized by ReviewService access keep their signature", () => {
  const url = `https://dev-api.lazyops.cloud/api/v1/media/${mediaId}/content?signature=a%2Fb`;
  assert.equal(getReviewMediaPreviewUrl(url), "");
  assert.equal(getReviewMediaPreviewUrl(url, true), url);
});

test("review attachment aliases are merged and deduplicated by media ID", () => {
  assert.deepEqual(getReviewMediaList({
    rating: 5,
    media: [],
    attachments: [{ mediaId }, { mediaId }],
  }), [{ mediaId, previewUrl: "" }]);
});

test("invalid image sources cannot become review preview URLs", () => {
  for (const url of [mediaId, "javascript:alert(1)", "//external.example/image.png", "https://user:pass@example.com/a", "data:image/png;base64,x"]) {
    assert.equal(getReviewMediaPreviewUrl(url), "");
  }
});

test("incrementReviewEtag increments the version integer inside double quotes", () => {
  assert.equal(incrementReviewEtag('"1"'), '"2"');
  assert.equal(incrementReviewEtag('W/"3"'), '"4"');
  assert.equal(incrementReviewEtag(null), '"2"');
});

test("normalizeReviewItem maps reviewId to id and formats etag from version", () => {
  const raw = {
    reviewId: "rev-123",
    targetType: "listing",
    targetId: "list-456",
    rating: 5,
    authorMaskedName: "Ng***n",
    version: 2,
  };
  const normalized = normalizeReviewItem(raw);
  assert.equal(normalized.id, "rev-123");
  assert.equal(getReviewId(normalized), "rev-123");
  assert.equal(normalized.authorName, "Ng***n");
  assert.equal(normalized.etag, '"2"');
});
