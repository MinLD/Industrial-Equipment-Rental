import test from "node:test";
import assert from "node:assert/strict";
import { renterAddressSchema } from "../src/lib/validations/renter-address.ts";
import { VIETNAM_PROVINCES } from "../src/lib/locations/vietnam-divisions.ts";

test("address preserves valid province and ward codes and rejects mismatched or missing codes", () => {
  const province = VIETNAM_PROVINCES.find((item) => item.wards.length > 0);
  const other = VIETNAM_PROVINCES.find((item) => item.code !== province.code && item.wards.length > 0);
  const address = { province: province.name, provinceCode: province.code, wardCode: province.wards[0].code,
    addressDetail: "123 Duong A", recipientName: "Nguyen Van A", recipientPhone: "0901234567" };
  const parsed = renterAddressSchema.safeParse(address);
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.wardCode, address.wardCode);
  assert.equal(renterAddressSchema.safeParse({ ...address, wardCode: other.wards[0].code }).success, false);
  assert.equal(renterAddressSchema.safeParse({ ...address, wardCode: "" }).success, false);
  assert.equal(renterAddressSchema.safeParse({ ...address, provinceCode: "" }).success, false);
});
