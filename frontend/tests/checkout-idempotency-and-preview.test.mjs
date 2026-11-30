import test from "node:test";
import assert from "node:assert/strict";

// Mock sessionStorage in Node test runner
const store = new Map();
globalThis.sessionStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};
globalThis.window = { sessionStorage: globalThis.sessionStorage };

const {
  computeCheckoutFingerprint,
  getCheckoutIdempotencyKey,
  getStoredCheckoutAttempt,
  getStoredCheckoutAttempts,
  markCheckoutAttemptInFlight,
  markCheckoutAttemptIndeterminate,
  rememberCheckoutAttempt,
  clearCheckoutAttempt,
  getLegacyV2StorageKey,
  migrateLegacyCheckoutData,
  areCheckoutContextsEqual,
  CheckoutIndeterminateConflictError,
  LEGACY_V1_STORAGE_KEY,
} = await import("../src/utils/checkout-idempotency.ts");

const {
  getCheckoutOperationRefetchInterval,
  getCheckoutOperationRetry,
  isCheckoutOperationTerminalFailure,
  shouldStopPolling,
} = await import("../src/utils/checkout-operation-policy.ts");

const { ApiError } = await import("../src/services/api-error.ts");

const {
  getOrderPaymentProgress,
} = await import("../src/utils/order-payment.ts");

test("areCheckoutContextsEqual correctly compares buyNow and cart contexts", () => {
  const c1 = { kind: "buyNow", listingId: "l1", quantity: 1, expectedStartDate: "2026-11-20", expectedEndDate: "2026-11-25" };
  const c2 = { kind: "buyNow", listingId: "l1", quantity: 1, expectedStartDate: "2026-11-20", expectedEndDate: "2026-11-25" };
  const c3 = { kind: "buyNow", listingId: "l1", quantity: 2, expectedStartDate: "2026-11-20", expectedEndDate: "2026-11-25" };
  assert.equal(areCheckoutContextsEqual(c1, c2), true);
  assert.equal(areCheckoutContextsEqual(c1, c3), false);

  const cart1 = { kind: "cart", cartItemIds: ["item-a", "item-b"] };
  const cart2 = { kind: "cart", cartItemIds: ["item-a", "item-b"] };
  const cart3 = { kind: "cart", cartItemIds: ["item-a", "item-c"] };
  assert.equal(areCheckoutContextsEqual(cart1, cart2), true);
  assert.equal(areCheckoutContextsEqual(cart1, cart3), false);
  assert.equal(areCheckoutContextsEqual(c1, cart1), false);
});

test("computeCheckoutFingerprint produces identical 64-char hex SHA-256 for identical order contents", async () => {
  const req1 = {
    buyNow: {
      equipmentListingId: "eq-123",
      quantity: 2,
      expectedStartDate: "2026-11-20",
      expectedEndDate: "2026-11-25",
    },
    deliveryMethod: "Delivery",
    returnMethod: "Return",
    addressId: "addr-001",
    deliveryNote: "Giao buoi sang",
    refundAccount: {
      bankCode: "VCB",
      accountNumber: "123456789",
      accountHolderName: "NGUYEN VAN A",
    },
    expectedTotalAmount: 5000000,
    termsAccepted: true,
  };

  const req2 = {
    buyNow: {
      equipmentListingId: "eq-123",
      quantity: 2,
      expectedStartDate: "2026-11-20",
      expectedEndDate: "2026-11-25",
    },
    deliveryMethod: "Delivery",
    returnMethod: "Return",
    addressId: "addr-001",
    deliveryNote: "Giao buoi sang",
    refundAccount: {
      bankCode: "VCB",
      accountNumber: "123456789",
      accountHolderName: "NGUYEN VAN A",
    },
    expectedTotalAmount: 5000000,
    termsAccepted: true,
  };

  const fp1 = await computeCheckoutFingerprint(req1);
  const fp2 = await computeCheckoutFingerprint(req2);
  assert.equal(fp1, fp2);
  assert.equal(fp1.length, 64);
  assert.match(fp1, /^[0-9a-f]{64}$/);
});

test("computeCheckoutFingerprint changes when order contents change", async () => {
  const req1 = {
    buyNow: {
      equipmentListingId: "eq-123",
      quantity: 2,
      expectedStartDate: "2026-11-20",
      expectedEndDate: "2026-11-25",
    },
    deliveryMethod: "Delivery",
    addressId: "addr-001",
    refundAccount: {
      bankCode: "VCB",
      accountNumber: "123456789",
      accountHolderName: "NGUYEN VAN A",
    },
    expectedTotalAmount: 5000000,
    termsAccepted: true,
  };

  const req2 = {
    ...req1,
    buyNow: {
      ...req1.buyNow,
      quantity: 3, // Changed quantity
    },
  };

  const fp1 = await computeCheckoutFingerprint(req1);
  const fp2 = await computeCheckoutFingerprint(req2);
  assert.notEqual(fp1, fp2);
});

test("stored attempt contains fingerprint and NEVER leaks raw bank account or PII in storage", async () => {
  globalThis.sessionStorage.clear();
  const userId = "user-pii-check";
  const req = {
    buyNow: {
      equipmentListingId: "eq-pii",
      quantity: 1,
      expectedStartDate: "2026-11-20",
      expectedEndDate: "2026-11-25",
    },
    deliveryMethod: "Delivery",
    addressId: "addr-1",
    deliveryNote: "Secret sensitive customer delivery note 9999",
    refundAccount: {
      bankCode: "VCB",
      accountNumber: "0999888777666",
      accountHolderName: "SECRET SENSITIVE HOLDER",
    },
    expectedTotalAmount: 1000000,
    termsAccepted: true,
  };

  const attempt = await getCheckoutIdempotencyKey(userId, req);
  assert.equal(attempt.version, 3);
  assert.ok(attempt.fingerprint);
  assert.equal(attempt.fingerprint.length, 64);

  // Read raw storage
  const rawStorage = globalThis.sessionStorage.getItem(attempt.storageKey);
  assert.ok(rawStorage);
  assert.equal(rawStorage.includes("0999888777666"), false, "Bank account number must NOT be in storage");
  assert.equal(rawStorage.includes("SECRET SENSITIVE HOLDER"), false, "Holder name must NOT be in storage");
  assert.equal(rawStorage.includes("Secret sensitive customer"), false, "Delivery note must NOT be in storage");
});

test("A -> B -> A navigation preserves attempt A key and allows multiple attempts to coexist", async () => {
  globalThis.sessionStorage.clear();
  const userId = "user-multi-context";

  const reqA = {
    buyNow: {
      equipmentListingId: "item-A",
      quantity: 1,
      expectedStartDate: "2026-11-20",
      expectedEndDate: "2026-11-25",
    },
    expectedTotalAmount: 100000,
    termsAccepted: true,
  };

  const reqB = {
    buyNow: {
      equipmentListingId: "item-B",
      quantity: 2,
      expectedStartDate: "2026-12-01",
      expectedEndDate: "2026-12-05",
    },
    expectedTotalAmount: 200000,
    termsAccepted: true,
  };

  // 1. Visit context A
  const attemptA1 = await getCheckoutIdempotencyKey(userId, reqA);
  assert.ok(attemptA1.key);

  // 2. Navigate to context B
  const attemptB1 = await getCheckoutIdempotencyKey(userId, reqB);
  assert.notEqual(attemptB1.key, attemptA1.key);

  // Both attempts must coexist in storage
  const allAttempts = getStoredCheckoutAttempts(userId);
  assert.equal(allAttempts.length, 2);

  // 3. Navigate back to context A -> exact same key A must be restored!
  const attemptA2 = await getCheckoutIdempotencyKey(userId, reqA);
  assert.equal(attemptA2.key, attemptA1.key);

  // 4. Complete attempt B and clear it -> attempt A must remain!
  clearCheckoutAttempt(userId, attemptB1.id);
  const remainingAttempts = getStoredCheckoutAttempts(userId);
  assert.equal(remainingAttempts.length, 1);
  assert.equal(remainingAttempts[0].id, attemptA1.id);

  // Context A is still fully preserved
  const storedA = getStoredCheckoutAttempt(userId, attemptA1.context);
  assert.equal(storedA?.key, attemptA1.key);
});

test("two different accounts do not share attempts or idempotency keys", async () => {
  globalThis.sessionStorage.clear();
  const userA = "user-isolated-A";
  const userB = "user-isolated-B";

  const req = {
    buyNow: {
      equipmentListingId: "item-shared-req",
      quantity: 1,
      expectedStartDate: "2026-11-20",
      expectedEndDate: "2026-11-25",
    },
    expectedTotalAmount: 100000,
    termsAccepted: true,
  };

  const attemptA = await getCheckoutIdempotencyKey(userA, req);
  const attemptB = await getCheckoutIdempotencyKey(userB, req);

  assert.notEqual(attemptA.key, attemptB.key);
  assert.equal(attemptA.userId, userA);
  assert.equal(attemptB.userId, userB);

  // Storage check
  const storedA = getStoredCheckoutAttempt(userA, attemptA.context);
  const storedB = getStoredCheckoutAttempt(userB, attemptB.context);
  assert.equal(storedA?.key, attemptA.key);
  assert.equal(storedB?.key, attemptB.key);
  assert.notEqual(storedA?.key, storedB?.key);
});

test("indeterminate attempt allows retry with same key when payload is unchanged, and blocks modification", async () => {
  globalThis.sessionStorage.clear();
  const userId = "user-indet-test";

  const req = {
    buyNow: {
      equipmentListingId: "eq-indet",
      quantity: 1,
      expectedStartDate: "2026-11-20",
      expectedEndDate: "2026-11-25",
    },
    expectedTotalAmount: 500000,
    termsAccepted: true,
  };

  const attempt = await getCheckoutIdempotencyKey(userId, req);
  // Mark in-flight then indeterminate (simulating dropped connection)
  markCheckoutAttemptInFlight(userId, attempt.id);
  markCheckoutAttemptIndeterminate(userId, attempt.id);

  // 1. Retry with identical payload -> reuses same key safely
  const retried = await getCheckoutIdempotencyKey(userId, req, attempt);
  assert.equal(retried.key, attempt.key);
  assert.equal(retried.status, "indeterminate");

  // 2. Modifying payload while indeterminate throws CheckoutIndeterminateConflictError
  const reqModified = {
    ...req,
    expectedTotalAmount: 600000,
  };
  await assert.rejects(
    async () => {
      await getCheckoutIdempotencyKey(userId, reqModified, attempt);
    },
    (err) => {
      assert.ok(err instanceof CheckoutIndeterminateConflictError);
      assert.ok(err.message.includes("chưa rõ kết quả"));
      return true;
    },
  );
});

test("rememberCheckoutAttempt distinguishes operation vs order references", () => {
  globalThis.sessionStorage.clear();
  const userId = "user-ref-types";
  const context = {
    kind: "buyNow",
    listingId: "l-1",
    quantity: 1,
    expectedStartDate: "2026-11-20",
    expectedEndDate: "2026-11-25",
  };

  const attempt = {
    version: 3,
    id: "att-1",
    userId,
    context,
    fingerprint: "fp1",
    key: "key-1",
    status: "pending",
    storageKey: `dprental:checkout:attempts:v3:${userId}`,
    reference: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  globalThis.sessionStorage.setItem(attempt.storageKey, JSON.stringify([attempt]));

  // Remember operation
  rememberCheckoutAttempt(userId, "operation", "op-999", "key-1");
  const storedOp = getStoredCheckoutAttempt(userId, context);
  assert.equal(storedOp?.reference?.kind, "operation");
  assert.equal(storedOp?.reference?.id, "op-999");
  assert.equal(storedOp?.operationId, "op-999");
  assert.equal(storedOp?.status, "in_flight");

  // Remember order
  rememberCheckoutAttempt(userId, "order", "ord-888", "key-1");
  const storedOrd = getStoredCheckoutAttempt(userId, context);
  assert.equal(storedOrd?.reference?.kind, "order");
  assert.equal(storedOrd?.reference?.id, "ord-888");
  assert.equal(storedOrd?.operationId, null);
  assert.equal(storedOrd?.status, "succeeded");
});

test("migration: legacy V2 attempt is atomically migrated to V3 and V2 key deleted only after read-back verification", async () => {
  globalThis.sessionStorage.clear();
  const userId = "user-v2-mig";
  const v2Key = getLegacyV2StorageKey(userId);

  const legacyV2 = {
    version: 2,
    userId,
    context: {
      kind: "buyNow",
      listingId: "item-v2",
      quantity: 1,
      expectedStartDate: "2026-11-20",
      expectedEndDate: "2026-11-25",
    },
    signature: '{"rawCleartextSecret": "123456789"}',
    key: "key-v2-existing",
    reference: { kind: "operation", id: "op-v2-active" },
  };
  globalThis.sessionStorage.setItem(v2Key, JSON.stringify(legacyV2));

  const result = await migrateLegacyCheckoutData(userId);
  assert.equal(result.migratedV2, true);

  // V2 key is deleted after verification
  assert.equal(globalThis.sessionStorage.getItem(v2Key), null);

  // V3 record is present
  const storedV3 = getStoredCheckoutAttempt(userId, legacyV2.context);
  assert.ok(storedV3);
  assert.equal(storedV3?.version, 3);
  assert.equal(storedV3?.key, "key-v2-existing");
  assert.equal(storedV3?.reference?.id, "op-v2-active");
});

test("migration: legacy V1 attempt is verified against server before claiming, and kept if unverified", async () => {
  globalThis.sessionStorage.clear();
  const currentUserId = "user-v1-mig";

  // Simulate legacy V1 attempt in global key
  globalThis.sessionStorage.setItem(
    LEGACY_V1_STORAGE_KEY,
    JSON.stringify({
      key: "v1-key-unclaimed",
      operationId: "op-v1-check",
    }),
  );

  // 1. If server rejects / returns 404 for this user -> record kept as unresolved
  const resUnverified = await migrateLegacyCheckoutData(currentUserId, {
    checkOperation: async () => null,
    checkOrder: async () => null,
  });
  assert.ok(resUnverified.unresolvedV1Attempt);
  assert.equal(globalThis.sessionStorage.getItem(LEGACY_V1_STORAGE_KEY) !== null, true);

  // 2. If server confirms operation belongs to this user -> claim and migrate
  const resVerified = await migrateLegacyCheckoutData(currentUserId, {
    checkOperation: async (id) => ({ operationId: id }),
  });
  assert.ok(resVerified.migratedV1Attempt);
  assert.equal(resVerified.migratedV1Attempt?.reference?.id, "op-v1-check");
  assert.equal(globalThis.sessionStorage.getItem(LEGACY_V1_STORAGE_KEY), null);
});

// Polling policy tests
test("polling policy: stops on 401, 403, and 404 without polling automatically", () => {
  const err401 = new ApiError({ status: 401, statusText: "Unauthorized" });
  const err403 = new ApiError({ status: 403, statusText: "Forbidden" });
  const err404 = new ApiError({ status: 404, statusText: "NotFound" });

  assert.equal(shouldStopPolling({ error: err401 }), true);
  assert.equal(shouldStopPolling({ error: err403 }), true);
  assert.equal(shouldStopPolling({ error: err404 }), true);

  assert.equal(getCheckoutOperationRefetchInterval({ state: { error: err401 } }), false);
  assert.equal(getCheckoutOperationRefetchInterval({ state: { error: err404 } }), false);
  assert.equal(getCheckoutOperationRetry(0, err404), false);
  assert.equal(getCheckoutOperationRetry(0, err401), false);
});

test("polling policy: transient errors retry up to 5 times then stop", () => {
  const transientErr = new Error("Network timeout");

  assert.equal(getCheckoutOperationRetry(0, transientErr), true);
  assert.equal(getCheckoutOperationRetry(4, transientErr), true);
  assert.equal(getCheckoutOperationRetry(5, transientErr), false);

  assert.equal(
    getCheckoutOperationRefetchInterval({
      state: { error: transientErr, errorUpdateCount: 5 },
    }),
    false,
  );
});

test("polling policy: stops on terminal failures and succeeded with orderId", () => {
  assert.equal(
    isCheckoutOperationTerminalFailure("FAILED"),
    true,
  );
  assert.equal(
    isCheckoutOperationTerminalFailure("TIMEDOUT"),
    true,
  );
  assert.equal(
    isCheckoutOperationTerminalFailure("TIMED_OUT"),
    true,
  );

  // Succeeded with order ID stops polling even if readyForPayment = false
  const succeededNotReady = {
    operationId: "op-succeeded-1",
    status: "SUCCEEDED",
    orderId: "ord-123",
    readyForPayment: false,
  };
  assert.equal(shouldStopPolling({ operation: succeededNotReady }), true);
  assert.equal(
    getCheckoutOperationRefetchInterval({ state: { data: succeededNotReady } }),
    false,
  );

  // Active in-flight operation continues polling
  const inFlight = {
    operationId: "op-pending",
    status: "PENDING",
  };
  assert.equal(shouldStopPolling({ operation: inFlight }), false);
  assert.equal(
    getCheckoutOperationRefetchInterval({ state: { data: inFlight } }),
    2000,
  );
});

test("getOrderPaymentProgress determines payment progress and sync status correctly", () => {
  const p1 = getOrderPaymentProgress("PENDING_PAYMENT", "UNPAID", "PAID");
  assert.equal(p1.isPaid, true);
  assert.equal(p1.needsOrderSync, true);
  assert.equal(p1.showSuccess, true);

  const p2 = getOrderPaymentProgress("AWAITING_HANDOVER", "PAID", "PAID");
  assert.equal(p2.isPaid, true);
  assert.equal(p2.needsOrderSync, false);
  assert.equal(p2.showSuccess, true);
});
