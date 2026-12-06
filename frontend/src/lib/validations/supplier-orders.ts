import { z } from "zod";
import { pickLocaleText } from "../../i18n/pure.ts";
import { reviewStatusSchema } from "./reviews.ts";
import { DEFAULT_RENTAL_SORT, rentalSortSchema } from "./rental-sort.ts";

export const supplierOrderStatusSchema = z.enum([
  "PENDING_PAYMENT",
  "PAID",
  "PENDING_SUPPLIER_CONFIRMATION",
  "AWAITING_HANDOVER",
  "IN_RENTAL",
  "PENDING_SETTLEMENT",
  "COMPLETED",
  "REJECTED",
  "EXPIRED",
  "CANCELLED",
]);

export const supplierOrdersQuerySchema = z.object({
  page: z.number().int().positive(),
  pageSize: z.number().int().min(1).max(100),
  status: supplierOrderStatusSchema.optional(),
  sort: rentalSortSchema.default(DEFAULT_RENTAL_SORT),
});

export const supplierRejectRequestSchema = z.object({
  rejectReason: z
    .string()
    .trim()
    .min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng nhập lý do từ chối.",
          "Please enter a rejection reason.",
        ),
    })
    .max(500, {
      error: () =>
        pickLocaleText(
          "Lý do từ chối tối đa 500 ký tự.",
          "Rejection reason must be at most 500 characters.",
        ),
    }),
  optionalNote: z
    .string()
    .trim()
    .max(2000, {
      error: () =>
        pickLocaleText(
          "Ghi chú tối đa 2.000 ký tự.",
          "Note must be at most 2,000 characters.",
        ),
    })
    .nullable()
    .optional(),
});

const supplierOrderFields = {
  subOrderId: z.uuid(),
  subOrderCode: z.string().nullable(),
  orderCode: z.string().nullable(),
  status: supplierOrderStatusSchema,
  currency: z.string().nullable(),
  totalRentalAmount: z.number().nonnegative(),
  totalDepositAmount: z.number().nonnegative(),
  totalAmount: z.number().nonnegative(),
  deliveryFee: z.number().nonnegative().optional().nullable(),
  returnFee: z.number().nonnegative().optional().nullable(),
  paidAt: z.string().nullable(),
  createdAt: z.string(),
};

export const supplierOrderSummarySchema = z.object({
  ...supplierOrderFields,
  itemCount: z.number().int().nonnegative(),
});

export const supplierOrdersPageSchema = z.object({
  items: z.array(supplierOrderSummarySchema).nullable(),
  page: z.number().int().positive(),
  pageSize: z.number().int().min(1).max(100),
  totalCount: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
});

export const supplierUnitSchema = z.object({
  assignmentId: z.uuid(),
  assetId: z.uuid(),
  status: z.string(),
  returnCondition: z.string().nullable(),
  handoverCondition: z.string().nullish(),
  handoverNote: z.string().nullish(),
  handoverMediaIds: z.array(z.uuid()).nullish(),
  returnNote: z.string().nullish(),
  returnMediaIds: z.array(z.uuid()).nullish(),
});

export const supplierUnitDetailSchema = z.object({
  rentalItemId: z.uuid(),
  equipmentListingId: z.uuid(),
  name: z.string().nullable(),
  unit: supplierUnitSchema,
  renterReturnEvidence: z.array(z.object({
    returnRequestId: z.uuid(),
    actualReturnAt: z.string(),
    submittedAt: z.string(),
    note: z.string().nullable(),
    mediaIds: z.array(z.uuid()).nullish(),
    status: z.string(),
  })).nullish(),
});

export const supplierOrderItemSchema = z.object({
  rentalItemId: z.uuid(),
  equipmentListingId: z.uuid(),
  name: z.string().nullable(),
  status: supplierOrderStatusSchema,
  quantity: z.number().int().positive(),
  startDate: z.string(),
  endDate: z.string(),
  rentalDays: z.number().int().positive(),
  dailyRate: z.number().nonnegative(),
  depositPerUnit: z.number().nonnegative(),
  rentalAmount: z.number().nonnegative(),
  depositAmount: z.number().nonnegative(),
  deliveryFee: z.number().nonnegative().optional().nullable(),
  returnFee: z.number().nonnegative().optional().nullable(),
  supplierConfirmationDeadline: z.string().nullable(),
  supplierDecisionAt: z.string().nullable(),
  pickupLocation: z.string().nullable(),
  units: z.array(supplierUnitSchema).nullable().optional(),
  handover: z.object({
    actualHandoverAt: z.string().nullable().optional(),
    note: z.string().nullable().optional(),
    renterAcknowledgedAt: z.string().nullable().optional(),
    renterAcknowledgementNote: z.string().nullable().optional(),
    actualRecipientName: z.string().nullable().optional(),
    actualRecipientPhone: z.string().nullable().optional(),
  }).nullable().optional(),
  returns: z.array(z.any()).nullable().optional(),
  returnRequests: z.array(z.any()).nullable().optional(),
  settlement: z.object({
    returnsCompletedAt: z.string().nullable().optional(),
    deductionDeadline: z.string().nullable().optional(),
    deductionStatus: z.string().nullable().optional(),
    proposedDeductionAmount: z.number().nullable().optional(),
    renterResponseDeadline: z.string().nullable().optional(),
    finalDeductionAmount: z.number().nullable().optional(),
    depositRefundAmount: z.number().nullable().optional(),
    settledAt: z.string().nullable().optional(),
  }).nullable().optional(),
  reviewStatus: reviewStatusSchema,
});

export const supplierOrderDetailSchema = z.object({
  ...supplierOrderFields,
  renterName: z.string().nullish(),
  orderId: z.string().uuid().optional().nullable(),
  delivery: z.object({
    method: z.string().nullable(),
    recipientName: z.string().nullable(),
    recipientPhone: z.string().nullable(),
    address: z.string().nullable(),
    note: z.string().nullable(),
  }).nullable(),
  items: z.array(supplierOrderItemSchema).nullable(),
  orderVersion: z.number().int().nonnegative(),
  supplierConfirmationDeadline: z.string().nullable().optional(),
});

