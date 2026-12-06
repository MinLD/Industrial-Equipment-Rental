import test from "node:test";
import assert from "node:assert/strict";
import {
  productCreateFormSchema,
  createEquipmentListingRequestSchema,
  createInventoryAssetRequestSchema,
  inventoryAssetFormSchema,
  inventoryAssetCreateFormSchema,
  inventoryAssetEditFormSchema,
  productInformationFormSchema,
} from "../src/lib/validations/inventory-product.ts";

test("inventory-product-serial: allows empty or missing serial number on create", () => {
  const validDraftData = {
    equipmentTypeId: "11111111-1111-1111-1111-111111111111",
    brandId: "22222222-2222-2222-2222-222222222222",
    name: "Máy quay Sony FX3",
    description: "Mô tả máy",
    model: "ILME-FX3",
    serialNumber: "", // Empty serial is permitted
    manufactureYear: "2024",
    mediaIds: [],
    dailyRate: "500000",
    weeklyRate: "3000000",
    monthlyRate: "10000000",
    depositAmount: "5000000",
    thumbnailMediaId: "",
    specInputs: ["4K", true],
  };

  const result = productCreateFormSchema.safeParse(validDraftData);
  assert.equal(result.success, true, "Draft form must accept empty serialNumber");
  assert.equal(result.data.serialNumber, "");
});

test("inventory-product-serial: createEquipmentListingRequestSchema accepts nullable serialNumber", () => {
  const requestWithNullSerial = {
    equipmentTypeId: "11111111-1111-1111-1111-111111111111",
    brandId: "22222222-2222-2222-2222-222222222222",
    name: "Máy quay Sony FX3",
    description: null,
    model: "ILME-FX3",
    serialNumber: null, // Null serial is permitted
    manufactureYear: 2024,
    mediaIds: [],
    schemaVersion: 1,
    specValues: { resolution: "4K" },
    rentalRate: null,
    depositAmount: 0,
    thumbnailMediaId: null,
  };

  const result = createEquipmentListingRequestSchema.safeParse(requestWithNullSerial);
  assert.equal(result.success, true, "Backend request must accept null serialNumber without generating fake serials");
  assert.equal(result.data.serialNumber, null);
});

test("inventory-product-serial: physical asset creation requires a trimmed serial number", () => {
  for (const serialNumber of [undefined, null, "", "   "]) {
    assert.equal(createInventoryAssetRequestSchema.safeParse({ serialNumber }).success, false);
    assert.equal(inventoryAssetCreateFormSchema.safeParse({ serialNumber }).success, false);
  }
  for (const schema of [createInventoryAssetRequestSchema, inventoryAssetCreateFormSchema]) {
    const result = schema.parse({ serialNumber: "  SN-001  " });
    assert.equal(result.serialNumber, "SN-001");
    assert.equal(schema.safeParse({ serialNumber: "x".repeat(101) }).success, false);
  }
  assert.equal(inventoryAssetEditFormSchema.safeParse({ serialNumber: "", manufactureYear: "2023" }).success, true);
  assert.equal(inventoryAssetFormSchema.safeParse({ serialNumber: "", manufactureYear: "" }).success, true);
});

test("inventory-product-serial: allows saving draft product information without images or rates", () => {
  const draftInfo = {
    brandId: "22222222-2222-2222-2222-222222222222",
    name: "Bản nháp thiết bị",
    description: "Đang soạn thảo",
    model: "FX3",
    manufactureYear: "",
    mediaIds: [],
    thumbnailMediaId: "",
    status: "2", // Inactive/Draft
  };

  const result = productInformationFormSchema.safeParse(draftInfo);
  assert.equal(result.success, true, "Draft information schema must not block saving without images");
});
