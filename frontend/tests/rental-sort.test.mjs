import test from "node:test";
import assert from "node:assert/strict";
import { API_ENDPOINTS } from "../src/config/api-endpoints.ts";
import { rentalSortSchema, normalizeRentalSort } from "../src/lib/validations/rental-sort.ts";
import { supplierOrdersQuerySchema } from "../src/lib/validations/supplier-orders.ts";
import { renterOrdersHref } from "../src/utils/renter-orders.ts";

const lists = {
  renter: API_ENDPOINTS.backend.rental.ordersList,
  supplier: API_ENDPOINTS.backend.rental.supplierSubOrdersList,
  admin: API_ENDPOINTS.backend.rental.adminOrders,
  refunds: API_ENDPOINTS.backend.rental.adminRefunds,
};

for (const [name, build] of Object.entries(lists)) {
  test(`${name} list defaults to NEWEST and sends both supported sort values with pagination`, () => {
    const initial = new URL(build({ page: 1, pageSize: 20 }), "https://local.invalid");
    assert.equal(initial.searchParams.get("sort"), "NEWEST");
    for (const sort of ["NEWEST", "OLDEST"]) {
      const url = new URL(build({ sort, status: "PENDING", page: 3, pageSize: 50 }), "https://local.invalid");
      assert.equal(url.searchParams.get("sort"), sort);
      assert.equal(url.searchParams.get("page") ?? url.searchParams.get("Page"), "3");
      assert.equal(url.searchParams.get("pageSize") ?? url.searchParams.get("PageSize"), "50");
      assert.equal(url.searchParams.get("status") ?? url.searchParams.get("Status"), "PENDING");
    }
  });
}

test("rental sort accepts only NEWEST or OLDEST and safely normalizes URL input", () => {
  for (const value of [undefined, null, "", "newest", "AMOUNT_ASC", ["OLDEST"]]) {
    assert.equal(normalizeRentalSort(value), "NEWEST");
    assert.equal(rentalSortSchema.safeParse(value).success, false);
  }
  assert.equal(normalizeRentalSort("OLDEST"), "OLDEST");
  assert.equal(supplierOrdersQuerySchema.parse({ page: 1, pageSize: 20 }).sort, "NEWEST");
  assert.equal(supplierOrdersQuerySchema.safeParse({ page: 1, pageSize: 20, sort: "AMOUNT_DESC" }).success, false);
});

test("renter pagination, filters and login destinations retain sort; filter changes reset the page", () => {
  const current = new URL(renterOrdersHref("COMPLETED", "REFUNDED", 3, "OLDEST"), "https://local.invalid");
  assert.equal(current.searchParams.get("page"), "3");
  assert.equal(current.searchParams.get("status"), "COMPLETED");
  assert.equal(current.searchParams.get("refundState"), "REFUNDED");
  assert.equal(current.searchParams.get("sort"), "OLDEST");
  const changed = new URL(renterOrdersHref("IN_RENTAL", null, 1, "OLDEST"), "https://local.invalid");
  assert.equal(changed.searchParams.get("sort"), "OLDEST");
  assert.equal(changed.searchParams.has("page"), false);
  assert.equal(changed.searchParams.has("refundState"), false);
});

test("Payment endpoints never send unsupported time or amount sort parameters", () => {
  for (const endpoint of [
    API_ENDPOINTS.backend.adminPayouts.list({ page: 2, pageSize: 20 }),
    API_ENDPOINTS.backend.manualRefunds.adminList({ page: 2, pageSize: 20 }),
    API_ENDPOINTS.backend.manualRefunds.list({ limit: 20 }),
  ]) {
    const query = new URL(endpoint, "https://local.invalid").searchParams;
    assert.equal(query.has("sort"), false);
    assert.equal(query.has("Sort"), false);
  }
});
