import test from "node:test";
import assert from "node:assert/strict";

const {
  deliveryZoneSchema,
  operatingHoursSchema,
  updateWarehouseDeliveryPolicyRequestSchema,
  warehouseDeliveryPolicyResponseSchema,
} = await import("../src/lib/validations/warehouse.ts");

test("deliveryZoneSchema validates valid delivery zone with province and ward", () => {
  const result = deliveryZoneSchema.safeParse({
    provinceCode: "01",
    wardCode: "00004",
    deliveryFeeVnd: 50000,
    returnFeeVnd: 50000,
  });
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.provinceCode, "01");
    assert.equal(result.data.wardCode, "00004");
    assert.equal(result.data.deliveryFeeVnd, 50000);
    assert.equal(result.data.returnFeeVnd, 50000);
  }
});

test("deliveryZoneSchema accepts province-wide zone where wardCode is null or empty", () => {
  const result = deliveryZoneSchema.safeParse({
    provinceCode: "79",
    wardCode: null,
    deliveryFeeVnd: 70000,
    returnFeeVnd: 70000,
  });
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.provinceCode, "79");
    assert.equal(result.data.wardCode, null);
  }
});

test("deliveryZoneSchema rejects negative fees or missing provinceCode", () => {
  const negativeFee = deliveryZoneSchema.safeParse({
    provinceCode: "79",
    wardCode: null,
    deliveryFeeVnd: -1000,
    returnFeeVnd: 50000,
  });
  assert.equal(negativeFee.success, false);

  const missingProvince = deliveryZoneSchema.safeParse({
    provinceCode: "",
    wardCode: null,
    deliveryFeeVnd: 50000,
    returnFeeVnd: 50000,
  });
  assert.equal(missingProvince.success, false);
});

test("operatingHoursSchema validates open/close times and closed days", () => {
  const result = operatingHoursSchema.safeParse({
    openTime: "08:30",
    closeTime: "17:30",
    closedDays: [0, 6],
  });
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.openTime, "08:30");
    assert.equal(result.data.closeTime, "17:30");
    assert.deepEqual(result.data.closedDays, [0, 6]);
  }
});

test("operatingHoursSchema rejects close time earlier than open time", () => {
  const invalidTime = operatingHoursSchema.safeParse({
    openTime: "18:00",
    closeTime: "08:00",
    closedDays: [],
  });
  assert.equal(invalidTime.success, false);
});

test("updateWarehouseDeliveryPolicyRequestSchema enforces unique delivery zones", () => {
  const duplicateZones = updateWarehouseDeliveryPolicyRequestSchema.safeParse({
    isPickupEnabled: true,
    operatingHours: {
      openTime: "08:00",
      closeTime: "18:00",
      closedDays: [0],
    },
    deliveryZones: [
      { provinceCode: "01", wardCode: "00001", deliveryFeeVnd: 50000, returnFeeVnd: 50000 },
      { provinceCode: "01", wardCode: "00001", deliveryFeeVnd: 60000, returnFeeVnd: 60000 },
    ],
  });
  assert.equal(duplicateZones.success, false);
});

test("warehouseDeliveryPolicyResponseSchema parses backend response correctly", () => {
  const raw = {
    warehouseId: "wh-001",
    supplierId: "sup-001",
    isPickupEnabled: true,
    operatingHours: {
      openTime: "08:00",
      closeTime: "18:00",
      closedDays: [0],
    },
    warehouseAddress: {
      provinceCode: "79",
      provinceName: "TP. Hồ Chí Minh",
      wardCode: "26734",
      wardName: "Phường Bến Nghé",
      addressDetail: "123 Lê Lợi",
    },
    deliveryZones: [
      {
        provinceCode: "79",
        provinceName: "TP. Hồ Chí Minh",
        wardCode: null,
        wardName: null,
        deliveryFeeVnd: 40000,
        returnFeeVnd: 40000,
      },
    ],
  };
  const result = warehouseDeliveryPolicyResponseSchema.safeParse(raw);
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.supplierId, "sup-001");
    assert.equal(result.data.isPickupEnabled, true);
    assert.equal(result.data.warehouseAddress?.provinceName, "TP. Hồ Chí Minh");
  }
});
