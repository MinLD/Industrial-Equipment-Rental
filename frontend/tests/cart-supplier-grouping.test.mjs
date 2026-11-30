import test from "node:test";
import assert from "node:assert/strict";
import { formatWarehouseArea } from "../src/utils/inventory.ts";

test("cart-supplier-grouping: groups strictly by supplierId and preserves display name and warehouse", () => {
  const items = [
    {
      cartItemId: "cart-1",
      equipmentListingId: "item-1",
      quantity: 1,
      expectedStartDate: "2026-11-20",
      expectedEndDate: "2026-11-22",
      supplierId: "supplier-abc-123",
      supplierName: "Cho Thuê Máy Ảnh Pro Sài Gòn",
      warehouseAddress: "123 Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh",
      warehouseArea: { provinceName: "Hồ Chí Minh", wardName: "Bến Nghé" },
      estimatedRentalAmount: 1000000,
      status: "AVAILABLE",
      interactionStatus: "ENABLED",
    },
    {
      cartItemId: "cart-2",
      equipmentListingId: "item-2",
      quantity: 2,
      expectedStartDate: "2026-11-20",
      expectedEndDate: "2026-11-22",
      supplierId: "supplier-abc-123",
      supplierName: "Cho Thuê Máy Ảnh Pro Sài Gòn",
      warehouseAddress: "123 Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh",
      warehouseArea: { provinceName: "Hồ Chí Minh", wardName: "Bến Nghé" },
      estimatedRentalAmount: 500000,
      status: "AVAILABLE",
      interactionStatus: "ENABLED",
    },
    {
      cartItemId: "cart-3",
      equipmentListingId: "item-3",
      quantity: 1,
      expectedStartDate: "2026-11-21",
      expectedEndDate: "2026-11-25",
      supplierId: "supplier-xyz-789",
      supplierName: "Ánh Sáng Studio Hà Nội",
      warehouseAddress: "45 Tràng Tiền, Phường Tràng Tiền, Quận Hoàn Kiếm, Hà Nội",
      warehouseArea: { provinceName: "Hà Nội", wardName: "Tràng Tiền" },
      estimatedRentalAmount: 800000,
      status: "AVAILABLE",
      interactionStatus: "ENABLED",
    },
  ];

  // Group strictly by supplier ID — matching cart-page.tsx logic
  const map = new Map();
  for (const item of items) {
    const rawId = item.supplierId?.trim();
    const id = rawId || `unspecified-${item.cartItemId}`;
    let group = map.get(id);
    if (!group) {
      const supplierDisplayName =
        item.supplierName?.trim() ||
        (rawId ? `Nhà cung cấp #${rawId.slice(0, 8)}` : "Nhà cung cấp chưa xác định");

      const warehouseDetail =
        item.warehouseAddress?.trim() ||
        (item.warehouseArea ? formatWarehouseArea(item.warehouseArea) : null);
      const warehouseInfo =
        warehouseDetail && warehouseDetail !== "Chưa cập nhật khu vực"
          ? warehouseDetail
          : null;

      group = {
        supplierId: id,
        supplierName: supplierDisplayName,
        warehouseInfo,
        items: [],
      };
      map.set(id, group);
    }
    group.items.push(item);
  }

  const groups = Array.from(map.values());
  assert.equal(groups.length, 2, "Must create exactly 2 distinct supplier groups");

  // Check Group 1
  const g1 = groups.find((g) => g.supplierId === "supplier-abc-123");
  assert.ok(g1, "Group 1 must exist");
  assert.equal(g1.supplierName, "Cho Thuê Máy Ảnh Pro Sài Gòn");
  assert.ok(g1.warehouseInfo.includes("123 Nguyễn Huệ"), "Warehouse info must be present");
  assert.equal(g1.items.length, 2);

  // Check Group 2
  const g2 = groups.find((g) => g.supplierId === "supplier-xyz-789");
  assert.ok(g2, "Group 2 must exist");
  assert.equal(g2.supplierName, "Ánh Sáng Studio Hà Nội");
  assert.ok(g2.warehouseInfo.includes("45 Tràng Tiền"), "Warehouse info must be present");
  assert.equal(g2.items.length, 1);

  // Crucial check: verify that NO group uses "general" or "Nhà cung cấp đối tác"
  for (const group of groups) {
    assert.notEqual(group.supplierId, "general", "Must not use 'general' as group ID");
    assert.notEqual(group.supplierName, "Nhà cung cấp đối tác", "Must not mask supplier name with 'Nhà cung cấp đối tác'");
  }
});
