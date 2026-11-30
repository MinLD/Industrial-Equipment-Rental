import test from "node:test";
import assert from "node:assert/strict";

import {
  calculateSupplierEarnings,
} from "../src/utils/supplier-orders.ts";
import {
  supplierOrderDetailSchema,
  supplierOrderItemSchema,
} from "../src/lib/validations/supplier-orders.ts";
import {
  resolveManualRefundStatus,
} from "../src/utils/order-payment.ts";

test("calculateSupplierEarnings: computes 5-part earnings breakdown correctly for Delivery orders", () => {
  const mockOrder = {
    totalRentalAmount: 2_000_000,
    totalDepositAmount: 10_000_000,
    deliveryFee: 150_000,
    returnFee: 150_000,
    delivery: { method: "Delivery" },
    items: [
      {
        settlement: {
          finalDeductionAmount: 500_000,
        },
      },
    ],
  };

  const breakdown = calculateSupplierEarnings(mockOrder);

  // 1. Tiền thuê
  assert.equal(breakdown.rentalAmount, 2_000_000);
  // 2. Phí sàn 10%
  assert.equal(breakdown.platformFee, 200_000);
  // 3. Khấu trừ cọc từ khách
  assert.equal(breakdown.deductions, 500_000);
  // 4. Vận chuyển nhận về (delivery + return)
  assert.equal(breakdown.shippingEarned, 300_000);
  // 5. Thực nhận dự kiến = 2,000,000 - 200,000 + 500,000 + 300,000 = 2,600,000
  assert.equal(breakdown.netSupplierPayable, 2_600_000);
  // Tiền cọc tạm giữ
  assert.equal(breakdown.depositHold, 10_000_000);
});

test("calculateSupplierEarnings: Pickup order sets shippingEarned to 0 regardless of fee fields", () => {
  const mockOrder = {
    totalRentalAmount: 1_000_000,
    totalDepositAmount: 5_000_000,
    deliveryFee: 100_000, // Even if populated erroneously, pickup means 0 earned
    returnFee: 100_000,
    delivery: { method: "Pickup" },
    items: [],
  };

  const breakdown = calculateSupplierEarnings(mockOrder);

  assert.equal(breakdown.rentalAmount, 1_000_000);
  assert.equal(breakdown.platformFee, 100_000);
  assert.equal(breakdown.deductions, 0);
  assert.equal(breakdown.shippingEarned, 0);
  assert.equal(breakdown.netSupplierPayable, 900_000);
  assert.equal(breakdown.depositHold, 5_000_000);
});

test("calculateSupplierEarnings: rounds 10% platform fee correctly for non-round amounts", () => {
  const mockOrder = {
    totalRentalAmount: 333_333,
    totalDepositAmount: 1_000_000,
    deliveryFee: 0,
    returnFee: 0,
    delivery: { method: "Delivery" },
    items: [],
  };

  const breakdown = calculateSupplierEarnings(mockOrder);

  // Math.round(333333 * 0.1) = 33333
  assert.equal(breakdown.platformFee, 33_333);
  assert.equal(breakdown.netSupplierPayable, 333_333 - 33_333);
});

test("supplierOrderDetailSchema & supplierOrderItemSchema: validate shipping fees & settlement deductions", () => {
  const validItem = {
    rentalItemId: "0194eb8f-0000-7000-8000-000000000001",
    equipmentListingId: "0194eb8f-0000-7000-8000-000000000002",
    name: "Máy toàn đạc Leica",
    status: "PAID",
    quantity: 1,
    startDate: "2026-12-01",
    endDate: "2026-12-05",
    rentalDays: 5,
    dailyRate: 400_000,
    depositPerUnit: 10_000_000,
    rentalAmount: 2_000_000,
    depositAmount: 10_000_000,
    deliveryFee: 150_000,
    returnFee: 150_000,
    supplierConfirmationDeadline: "2026-11-15T10:00:00Z",
    supplierDecisionAt: null,
    pickupLocation: "Kho Hà Nội",
    reviewStatus: {
      hasReviewed: false,
      canReview: false,
    },
    settlement: {
      returnsCompletedAt: "2026-12-05T17:00:00Z",
      deductionDeadline: "2026-12-06T17:00:00Z",
      deductionStatus: "ACCEPTED",
      proposedDeductionAmount: 500_000,
      renterResponseDeadline: null,
      finalDeductionAmount: 500_000,
      depositRefundAmount: 9_500_000,
      settledAt: "2026-12-06T12:00:00Z",
    },
  };

  const itemParse = supplierOrderItemSchema.safeParse(validItem);
  assert.equal(itemParse.success, true);

  const validDetail = {
    subOrderId: "0194eb8f-0000-7000-8000-000000000010",
    subOrderCode: "SUB-001",
    orderCode: "ORD-001",
    status: "PAID",
    currency: "VND",
    totalRentalAmount: 2_000_000,
    totalDepositAmount: 10_000_000,
    totalAmount: 12_300_000,
    deliveryFee: 150_000,
    returnFee: 150_000,
    paidAt: "2026-11-14T08:00:00Z",
    createdAt: "2026-11-14T07:30:00Z",
    delivery: {
      method: "Delivery",
      recipientName: "Nguyễn Văn A",
      recipientPhone: "0901234567",
      address: "123 Đường Láng, Hà Nội",
      note: "Giao trong giờ hành chính",
    },
    items: [validItem],
    orderVersion: 1,
  };

  const detailParse = supplierOrderDetailSchema.safeParse(validDetail);
  assert.equal(detailParse.success, true);
});

test("resolveManualRefundStatus: maps 3-state refund flow correctly", () => {
  // REQUESTED -> "Đã tạo yêu cầu"
  const requested = resolveManualRefundStatus("REQUESTED");
  assert.equal(requested.label, "Đã tạo yêu cầu");
  assert.equal(requested.variant, "muted");

  // PENDING_TRANSFER / PENDING / 1 -> "Chờ xử lý chuyển khoản"
  const pendingTransfer = resolveManualRefundStatus("PENDING_TRANSFER");
  assert.equal(pendingTransfer.label, "Chờ xử lý chuyển khoản");
  assert.equal(pendingTransfer.variant, "warning");

  const pending = resolveManualRefundStatus("PENDING");
  assert.equal(pending.label, "Chờ xử lý chuyển khoản");
  assert.equal(pending.variant, "warning");

  const code1 = resolveManualRefundStatus(1);
  assert.equal(code1.label, "Chờ xử lý chuyển khoản");
  assert.equal(code1.variant, "warning");

  // COMPLETED / 2 -> "Đã hoàn thực tế"
  const completed = resolveManualRefundStatus("COMPLETED");
  assert.equal(completed.label, "Đã hoàn thực tế");
  assert.equal(completed.variant, "success");

  const code2 = resolveManualRefundStatus(2);
  assert.equal(code2.label, "Đã hoàn thực tế");
  assert.equal(code2.variant, "success");

  // Neutral / Undefined
  const unknown = resolveManualRefundStatus(null);
  assert.equal(unknown.label, "Không xác định");
  assert.equal(unknown.variant, "muted");
});
