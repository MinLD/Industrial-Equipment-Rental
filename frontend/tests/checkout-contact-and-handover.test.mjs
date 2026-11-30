import test from "node:test";
import assert from "node:assert/strict";

const { buyNowCheckoutSchema } = await import("../src/lib/validations/checkout.ts");
const { supplierOrderItemSchema, supplierOrderDetailSchema } = await import("../src/lib/validations/supplier-orders.ts");

const validUuid1 = "10000000-0000-4000-8000-000000000001";

test("buyNowCheckoutSchema validates contact fields in real checkout schema", () => {
  const pickupValid = buyNowCheckoutSchema.safeParse({
    deliveryMethod: "Pickup",
    recipientName: "Nguyen Van A",
    recipientPhone: "0912345678",
    bankAccountId: "bank-1",
    termsAccepted: true,
    saveContactToAccount: true,
  });
  assert.equal(pickupValid.success, true);
  if (pickupValid.success) {
    assert.equal(pickupValid.data.saveContactToAccount, true);
    assert.equal(pickupValid.data.recipientName, "Nguyen Van A");
    assert.equal(pickupValid.data.recipientPhone, "0912345678");
  }

  const pickupInvalidPhone = buyNowCheckoutSchema.safeParse({
    deliveryMethod: "Pickup",
    recipientName: "Nguyen Van A",
    recipientPhone: "123456",
    bankAccountId: "bank-1",
    termsAccepted: true,
    saveContactToAccount: true,
  });
  assert.equal(pickupInvalidPhone.success, false);
});

test("supplierOrderItemSchema parses handover recipient contracts without fabricated defaults", () => {
  const itemWithActualRecipient = {
    rentalItemId: validUuid1,
    equipmentListingId: validUuid1,
    name: "Máy ủi Komatsu",
    status: "AWAITING_HANDOVER",
    quantity: 1,
    startDate: "2026-11-20T00:00:00Z",
    endDate: "2026-11-25T00:00:00Z",
    rentalDays: 5,
    dailyRate: 1500000,
    depositPerUnit: 5000000,
    rentalAmount: 7500000,
    depositAmount: 5000000,
    supplierConfirmationDeadline: null,
    supplierDecisionAt: null,
    pickupLocation: null,
    handover: {
      actualHandoverAt: "2026-11-20T08:00:00Z",
      note: "Bàn giao tại cổng công trường",
      actualRecipientName: "Trần Văn Người Nhận Thay",
      actualRecipientPhone: "0987654321",
    },
    reviewStatus: "NONE",
  };

  const parsed = supplierOrderItemSchema.safeParse(itemWithActualRecipient);
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.handover?.actualRecipientName, "Trần Văn Người Nhận Thay");
    assert.equal(parsed.data.handover?.actualRecipientPhone, "0987654321");
  }
});

test("supplierOrderDetailSchema parses delivery recipient snapshot correctly", () => {
  const orderDetail = {
    subOrderId: validUuid1,
    subOrderCode: "ORD-SUB-001",
    orderCode: "ORD-001",
    status: "AWAITING_HANDOVER",
    currency: "VND",
    totalRentalAmount: 7500000,
    totalDepositAmount: 5000000,
    totalAmount: 12500000,
    deliveryFee: 0,
    returnFee: 0,
    paidAt: "2026-11-20T00:00:00Z",
    createdAt: "2026-11-20T00:00:00Z",
    orderId: validUuid1,
    delivery: {
      method: "Pickup",
      recipientName: "Lê Văn Chủ Thuê",
      recipientPhone: "0901234567",
      address: null,
      note: null,
    },
    items: [],
    orderVersion: 1,
  };

  const parsed = supplierOrderDetailSchema.safeParse(orderDetail);
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.delivery?.recipientName, "Lê Văn Chủ Thuê");
    assert.equal(parsed.data.delivery?.recipientPhone, "0901234567");
  }
});
