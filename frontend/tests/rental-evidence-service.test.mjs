import test from "node:test";
import assert from "node:assert/strict";
import { getRentalEvidenceAccess, getSupplierUnitEvidence } from "../src/services/rental-evidence-service.ts";

const itemId = "10000000-0000-4000-8000-000000000001";
const mediaId = "40000000-0000-4000-8000-000000000001";
const subOrderId = "20000000-0000-4000-8000-000000000001";
const access = () => ({ mediaId, url: "https://images.example.test/private.jpg?signature=test", expiresAtUtc: new Date(Date.now() + 60_000).toISOString() });

async function withFetch(handler, run) {
  const previous = globalThis.fetch;
  globalThis.fetch = handler;
  try { await run(); } finally { globalThis.fetch = previous; }
}

test("private evidence is read through the item BFF with credentials and no cache", async () => {
  await withFetch(async (url, init) => {
    assert.equal(url, `/api/backend/api/v1/rental/items/${itemId}/evidence/${mediaId}/access`);
    assert.equal(init.credentials, "include");
    assert.equal(init.cache, "no-store");
    return Response.json(access());
  }, async () => assert.equal((await getRentalEvidenceAccess(itemId, mediaId)).mediaId, mediaId));
});

test("invalid, expired and mismatched evidence links fail without using public media", async () => {
  for (const value of [
    { ...access(), url: "javascript:alert(1)" },
    { ...access(), expiresAtUtc: "2020-01-01T00:00:00Z" },
    { ...access(), mediaId: itemId },
  ]) {
    let calls = 0;
    await withFetch(async () => { calls++; return Response.json(value); }, async () => {
      await assert.rejects(getRentalEvidenceAccess(itemId, mediaId));
      assert.equal(calls, 1);
    });
  }
});

test("denied evidence access preserves the API status", async () => {
  await withFetch(async () => Response.json({ detail: "Not found" }, { status: 404 }), async () => {
    await assert.rejects(getRentalEvidenceAccess(itemId, mediaId), (error) => error.status === 404);
  });
});

test("supplier detail keeps renter photos and rejects a response for another machine", async () => {
  const detail = {
    rentalItemId: itemId, equipmentListingId: itemId, name: "Máy",
    unit: { assignmentId: mediaId, assetId: mediaId, status: "HANDED_OVER", returnCondition: null, handoverMediaIds: [itemId] },
    renterReturnEvidence: [{ returnRequestId: itemId, actualReturnAt: "2026-11-25T00:00:00Z", submittedAt: "2026-11-25T00:00:00Z", note: null, mediaIds: [mediaId], status: "PENDING_SUPPLIER_CONFIRMATION" }],
  };
  await withFetch(async (url) => {
    assert.ok(url.endsWith(`/supplier/sub-orders/${subOrderId}/items/${itemId}/units/${mediaId}`));
    return Response.json(detail);
  }, async () => {
    const result = await getSupplierUnitEvidence(subOrderId, itemId, mediaId);
    assert.deepEqual(result.renterReturnEvidence[0].mediaIds, [mediaId]);
  });
  await withFetch(async () => Response.json(detail), async () => {
    await assert.rejects(getSupplierUnitEvidence(subOrderId, itemId, itemId), /không khớp/);
  });
});
