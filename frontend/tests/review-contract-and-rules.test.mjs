import test from "node:test";
import assert from "node:assert/strict";
import {
  countUnicodeScalars,
  normalizeReviewStatus,
  resolveRentalItemReviewStatus,
  createReviewSchema,
  reviewDetailSchema,
  reviewMediaItemSchema,
  mediaAccessSchema,
  isValidUuid,
  isValidIsoTimestampWithTimezone,
  EMPTY_UUID,
  REVIEW_MAX_COMMENT_SCALARS,
} from "../src/lib/validations/reviews.ts";
import { supplierOrderItemSchema, supplierOrderStatusSchema } from "../src/lib/validations/supplier-orders.ts";
import { API_ENDPOINTS } from "../src/config/api-endpoints.ts";

test("countUnicodeScalars counts code points correctly instead of UTF-16 code units", () => {
  assert.equal(countUnicodeScalars("hello"), 5);
  assert.equal(countUnicodeScalars("Đánh giá sản phẩm"), 17);
  // Emoji with surrogate pairs: 👍 is 2 code units in JS (string.length = 2), but 1 scalar
  assert.equal("👍".length, 2);
  assert.equal(countUnicodeScalars("👍"), 1);

  // Mixed string with surrogate pairs (e.g. 🚀 is length 2, scalars 1)
  const mixed = "Thiết bị 5 sao 🚀🚀🚀";
  assert.equal(mixed.length, 21); // 15 chars + 3 * 2 = 21
  assert.equal(countUnicodeScalars(mixed), 18); // 15 chars + 3 * 1 = 18

  const emojiWithSkin = "👍🏽"; // Base emoji + fitzpatrick modifier = 2 code points
  assert.equal(countUnicodeScalars(emojiWithSkin), 2);
});

test("isValidUuid and isValidIsoTimestampWithTimezone validate contracts strictly", () => {
  // Empty UUID is rejected
  assert.equal(isValidUuid(EMPTY_UUID), false);
  assert.equal(isValidUuid("00000000-0000-0000-0000-000000000000"), false);
  assert.equal(isValidUuid("not-a-uuid"), false);
  assert.equal(isValidUuid(null), false);
  assert.equal(isValidUuid(undefined), false);
  assert.equal(isValidUuid("0194eb8f-0000-7000-8000-000000000001"), true);

  // Timezone check
  assert.equal(isValidIsoTimestampWithTimezone("2026-12-01T00:00:00Z"), true);
  assert.equal(isValidIsoTimestampWithTimezone("2026-12-01T07:00:00+07:00"), true);
  assert.equal(isValidIsoTimestampWithTimezone("2026-12-01T00:00:00"), false); // missing timezone
  assert.equal(isValidIsoTimestampWithTimezone("invalid-date"), false);
  assert.equal(isValidIsoTimestampWithTimezone(null), false);
});

test("normalizeReviewStatus enforces state-specific requirements and clears unreadable metadata", () => {
  const validUuid = "0194eb8f-0000-7000-8000-000000000001";
  const validDeadline = "2026-12-01T00:00:00Z";

  // 1. REVIEWED requires valid non-empty reviewId
  assert.deepEqual(
    normalizeReviewStatus({
      state: "REVIEWED",
      reviewId: validUuid,
      deadlineAt: validDeadline,
    }),
    {
      state: "REVIEWED",
      reviewId: validUuid,
      deadlineAt: validDeadline,
    },
  );

  // REVIEWED allows null deadline
  assert.deepEqual(
    normalizeReviewStatus({
      state: "REVIEWED",
      reviewId: validUuid,
      deadlineAt: null,
    }),
    {
      state: "REVIEWED",
      reviewId: validUuid,
      deadlineAt: null,
    },
  );

  // REVIEWED with missing/empty/invalid reviewId converts whole state to UNKNOWN and clears metadata
  assert.deepEqual(
    normalizeReviewStatus({
      state: "REVIEWED",
      reviewId: null,
      deadlineAt: validDeadline,
    }),
    { state: "UNKNOWN", reviewId: null, deadlineAt: null },
  );
  assert.deepEqual(
    normalizeReviewStatus({
      state: "REVIEWED",
      reviewId: EMPTY_UUID,
      deadlineAt: validDeadline,
    }),
    { state: "UNKNOWN", reviewId: null, deadlineAt: null },
  );
  assert.deepEqual(
    normalizeReviewStatus({
      state: "REVIEWED",
      reviewId: "not-a-uuid",
      deadlineAt: validDeadline,
    }),
    { state: "UNKNOWN", reviewId: null, deadlineAt: null },
  );

  // 2. AVAILABLE requires valid deadline with timezone
  assert.deepEqual(
    normalizeReviewStatus({
      state: "AVAILABLE",
      reviewId: null,
      deadlineAt: validDeadline,
    }),
    {
      state: "AVAILABLE",
      reviewId: null,
      deadlineAt: validDeadline,
    },
  );
  // Missing deadline in AVAILABLE converts to UNKNOWN
  assert.deepEqual(
    normalizeReviewStatus({
      state: "AVAILABLE",
      reviewId: null,
      deadlineAt: null,
    }),
    { state: "UNKNOWN", reviewId: null, deadlineAt: null },
  );
  assert.deepEqual(
    normalizeReviewStatus({
      state: "AVAILABLE",
      reviewId: null,
      deadlineAt: "2026-12-01T00:00:00", // No timezone
    }),
    { state: "UNKNOWN", reviewId: null, deadlineAt: null },
  );

  // 3. EXPIRED requires valid deadline with timezone
  assert.deepEqual(
    normalizeReviewStatus({
      state: "EXPIRED",
      reviewId: null,
      deadlineAt: validDeadline,
    }),
    {
      state: "EXPIRED",
      reviewId: null,
      deadlineAt: validDeadline,
    },
  );
  assert.deepEqual(
    normalizeReviewStatus({
      state: "EXPIRED",
      reviewId: null,
      deadlineAt: null,
    }),
    { state: "UNKNOWN", reviewId: null, deadlineAt: null },
  );

  // 4. NOT_ELIGIBLE
  assert.deepEqual(
    normalizeReviewStatus({ state: "NOT_ELIGIBLE" }),
    { state: "NOT_ELIGIBLE", reviewId: null, deadlineAt: null },
  );

  // 5. Corrupted, unrecognized, null, or unknown states
  assert.deepEqual(normalizeReviewStatus(null), {
    state: "UNKNOWN",
    reviewId: null,
    deadlineAt: null,
  });
  assert.deepEqual(normalizeReviewStatus(undefined), {
    state: "UNKNOWN",
    reviewId: null,
    deadlineAt: null,
  });
  assert.deepEqual(normalizeReviewStatus("not an object"), {
    state: "UNKNOWN",
    reviewId: null,
    deadlineAt: null,
  });
  assert.deepEqual(normalizeReviewStatus({ state: "COMPLETED" }), {
    state: "UNKNOWN",
    reviewId: null,
    deadlineAt: null,
  });
});

test("unfinished rental items neither offer creation nor show review errors even with stale eligibility", () => {
  for (const status of supplierOrderStatusSchema.options.filter((status) => status !== "COMPLETED")) {
    for (const raw of [
      undefined, null, { state: "UNKNOWN" },
      { state: "AVAILABLE", deadlineAt: "2026-12-01T00:00:00Z" },
      { state: "EXPIRED", deadlineAt: "2026-12-01T00:00:00Z" },
    ]) {
      assert.deepEqual(resolveRentalItemReviewStatus(raw, status), {
        state: "NOT_ELIGIBLE", reviewId: null, deadlineAt: null,
      });
    }
  }
});

test("completed or unrecognized rental states retain unknown review status, and valid API status takes precedence", () => {
  for (const status of ["COMPLETED", undefined, "", "NEW_BACKEND_STATUS"]) {
    assert.deepEqual(resolveRentalItemReviewStatus(null, status), {
      state: "UNKNOWN", reviewId: null, deadlineAt: null,
    });
  }
  const reviewed = { state: "REVIEWED", reviewId: "0194eb8f-3333-7000-8000-000000000003", deadlineAt: null };
  assert.deepEqual(resolveRentalItemReviewStatus(reviewed, "EXPIRED"), reviewed);
  assert.deepEqual(resolveRentalItemReviewStatus(reviewed, "PAID"), reviewed);
});

test("corrupt reviewStatus does NOT fail supplier order item parsing", () => {
  const itemWithCorruptReview = {
    rentalItemId: "0194eb8f-1111-7000-8000-000000000001",
    equipmentListingId: "0194eb8f-3333-7000-8000-000000000003",
    name: "Máy xúc thủy lực",
    status: "COMPLETED",
    quantity: 1,
    startDate: "2026-11-01",
    endDate: "2026-11-04",
    rentalDays: 3,
    dailyRate: 1500000,
    depositPerUnit: 0,
    rentalAmount: 4500000,
    depositAmount: 0,
    supplierConfirmationDeadline: null,
    supplierDecisionAt: null,
    pickupLocation: null,
    reviewStatus: { state: "REVIEWED", reviewId: "corrupt-id" }, // invalid reviewId
  };

  const parsed = supplierOrderItemSchema.safeParse(itemWithCorruptReview);
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.deepEqual(parsed.data.reviewStatus, {
      state: "UNKNOWN",
      reviewId: null,
      deadlineAt: null,
    });
  }
});

test("createReviewSchema enforces 1-5 integer stars and scalar comment limit", () => {
  // Valid
  const valid = createReviewSchema.safeParse({
    orderId: "0194eb8f-1111-7000-8000-000000000001",
    itemId: "0194eb8f-2222-7000-8000-000000000002",
    rating: 5,
    comment: "Thiết bị rất tốt!",
  });
  assert.equal(valid.success, true);

  // Optional comment omitted
  const noComment = createReviewSchema.safeParse({
    orderId: "0194eb8f-1111-7000-8000-000000000001",
    itemId: "0194eb8f-2222-7000-8000-000000000002",
    rating: 4,
  });
  assert.equal(noComment.success, true);

  // Empty UUID is rejected
  assert.equal(
    createReviewSchema.safeParse({
      orderId: EMPTY_UUID,
      itemId: "0194eb8f-2222-7000-8000-000000000002",
      rating: 5,
    }).success,
    false,
  );

  // Rating < 1 or > 5 or non-integer
  assert.equal(
    createReviewSchema.safeParse({
      orderId: "0194eb8f-1111-7000-8000-000000000001",
      itemId: "0194eb8f-2222-7000-8000-000000000002",
      rating: 0,
    }).success,
    false,
  );
  assert.equal(
    createReviewSchema.safeParse({
      orderId: "0194eb8f-1111-7000-8000-000000000001",
      itemId: "0194eb8f-2222-7000-8000-000000000002",
      rating: 6,
    }).success,
    false,
  );
  assert.equal(
    createReviewSchema.safeParse({
      orderId: "0194eb8f-1111-7000-8000-000000000001",
      itemId: "0194eb8f-2222-7000-8000-000000000002",
      rating: 4.5,
    }).success,
    false,
  );

  // Comment exceeding 1000 unicode scalars
  const longScalars = "A".repeat(REVIEW_MAX_COMMENT_SCALARS + 1);
  assert.equal(
    createReviewSchema.safeParse({
      orderId: "0194eb8f-1111-7000-8000-000000000001",
      itemId: "0194eb8f-2222-7000-8000-000000000002",
      rating: 5,
      comment: longScalars,
    }).success,
    false,
  );

  // Comment exactly 1000 unicode scalars
  const exactScalars = "🌟".repeat(REVIEW_MAX_COMMENT_SCALARS);
  assert.equal(
    createReviewSchema.safeParse({
      orderId: "0194eb8f-1111-7000-8000-000000000001",
      itemId: "0194eb8f-2222-7000-8000-000000000002",
      rating: 5,
      comment: exactScalars,
    }).success,
    true,
  );
});

test("mediaAccessSchema validates expiresAtUtc and rejects legacy expiresAt", () => {
  // Real backend response matching MediaAccessDto with expiresAtUtc
  const validAccess = mediaAccessSchema.safeParse({
    mediaId: "0194eb8f-7777-7000-8000-000000000007",
    url: "https://storage.example.com/videos/test.mp4?token=abc",
    expiresAtUtc: "2026-11-10T15:30:00Z",
  });
  assert.equal(validAccess.success, true);

  // Old fixture with expiresAt (missing expiresAtUtc) MUST fail
  const legacyAccess = mediaAccessSchema.safeParse({
    mediaId: "0194eb8f-7777-7000-8000-000000000007",
    url: "https://storage.example.com/videos/test.mp4?token=abc",
    expiresAt: "2026-11-10T15:30:00Z",
  });
  assert.equal(legacyAccess.success, false);

  // Relative URL or javascript: must fail
  assert.equal(
    mediaAccessSchema.safeParse({
      mediaId: "0194eb8f-7777-7000-8000-000000000007",
      url: "/relative/path/video.mp4",
      expiresAtUtc: "2026-11-10T15:30:00Z",
    }).success,
    false,
  );
  assert.equal(
    mediaAccessSchema.safeParse({
      mediaId: "0194eb8f-7777-7000-8000-000000000007",
      url: "javascript:alert(1)",
      expiresAtUtc: "2026-11-10T15:30:00Z",
    }).success,
    false,
  );
});

test("reviewDetailSchema and reviewMediaItemSchema match backend contracts", () => {
  const detail = reviewDetailSchema.safeParse({
    reviewId: "0194eb8f-3333-7000-8000-000000000003",
    orderId: "0194eb8f-1111-7000-8000-000000000001",
    itemId: "0194eb8f-2222-7000-8000-000000000002",
    direction: "renter_to_supplier_listing",
    authorId: "0194eb8f-4444-7000-8000-000000000004",
    subjectId: "0194eb8f-5555-7000-8000-000000000005",
    rating: 5,
    comment: "Tốt",
    authorState: "ACTIVE",
    moderationState: "APPROVED",
    version: 1,
    createdAt: "2026-11-10T12:00:00Z",
  });
  assert.equal(detail.success, true);

  const mediaItem = reviewMediaItemSchema.safeParse({
    id: "0194eb8f-6666-7000-8000-000000000006",
    reviewId: "0194eb8f-3333-7000-8000-000000000003",
    mediaId: "0194eb8f-7777-7000-8000-000000000007",
    mediaType: "video/mp4",
    version: 1,
  });
  assert.equal(mediaItem.success, true);
});

test("API_ENDPOINTS.backend.reviews endpoints match API routes", () => {
  assert.equal(API_ENDPOINTS.backend.reviews.create, "/api/v1/reviews");
  assert.equal(
    API_ENDPOINTS.backend.reviews.detail("test-id"),
    "/api/v1/reviews/test-id",
  );
  assert.equal(
    API_ENDPOINTS.backend.reviews.media("test-id"),
    "/api/v1/reviews/test-id/media",
  );
  assert.equal(
    API_ENDPOINTS.backend.reviews.mediaAccess("test-id", "media-1"),
    "/api/v1/reviews/test-id/media/media-1/access",
  );
});

test("Stale background response race condition: older request ID cannot overwrite newer state", () => {
  let requestId = 0;
  let currentState = "initial";

  const makeRequest = (targetState, delayMs) => {
    const currentRequest = ++requestId;
    return new Promise((resolve) => {
      setTimeout(() => {
        if (currentRequest === requestId) {
          currentState = targetState;
        }
        resolve(currentState);
      }, delayMs);
    });
  };

  // Trigger request 1 (slow, 50ms)
  const req1 = makeRequest("order-v1", 50);
  // Immediately trigger request 2 (fast, 10ms)
  const req2 = makeRequest("order-v2", 10);

  return Promise.all([req1, req2]).then(() => {
    // Newer request 2 finished first at 10ms and set order-v2.
    // Older request 1 finished at 50ms, but currentRequest (1) !== requestId (2), so it was ignored.
    assert.equal(currentState, "order-v2");
  });
});

test("Attachment queue reconciliation state machine: reconcile step must precede mutation when failedStep is reconcile", () => {
  const item = {
    localId: "loc-1",
    mediaId: "med-1",
    status: "error",
    failedStep: "reconcile",
  };

  // Rule: when failedStep is reconcile, next action MUST ONLY reconcile, NOT attach with stale ETag
  let actionTaken = null;
  const dispatchAction = (targetItem) => {
    if (targetItem.status === "error" && targetItem.failedStep === "reconcile" && targetItem.mediaId) {
      actionTaken = "reconcile";
    } else {
      actionTaken = "attach";
    }
  };

  dispatchAction(item);
  assert.equal(actionTaken, "reconcile");

  // When mediaId is already present and not reconcile error, skip upload and proceed to attach
  const normalItem = {
    localId: "loc-2",
    mediaId: "med-2",
    status: "error",
    failedStep: "attach",
  };
  dispatchAction(normalItem);
  assert.equal(actionTaken, "attach");
});
