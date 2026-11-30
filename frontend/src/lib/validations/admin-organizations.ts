import { z } from "zod";

import { pickLocaleText } from "../../i18n/pure.ts";
import { organizationResponseSchema } from "@/lib/validations/organization";

export const adminOrganizationsQuerySchema = z.object({
  page: z.number().int().positive().default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
  search: z
    .string()
    .trim()
    .max(200, {
      error: () =>
        pickLocaleText(
          "Tìm kiếm tối đa 200 ký tự.",
          "Search must be at most 200 characters.",
        ),
    })
    .default(""),
  status: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]).optional(),
});

export const adminOrganizationListSchema = z.object({
  items: z.array(organizationResponseSchema.pick({
    id: true,
    name: true,
    slug: true,
    type: true,
    status: true,
    logoMediaId: true,
    logoUrl: true,
    province: true,
    createdAtUtc: true,
  })),
  page: z.number().int().positive(),
  pageSize: z.number().int().min(1).max(100),
  totalCount: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
});

export const adminOrganizationDetailSchema = organizationResponseSchema.extend({
  reviewedAtUtc: z.string().nullable().optional(),
});

export const adminOrganizationHistoryQuerySchema = z.object({
  page: z.number().int().positive().default(1),
  pageSize: z.number().int().min(1).max(100).default(10),
  search: z
    .string()
    .trim()
    .max(200, {
      error: () =>
        pickLocaleText(
          "Tìm kiếm tối đa 200 ký tự.",
          "Search must be at most 200 characters.",
        ),
    })
    .default(""),
});

export const adminOrganizationHistorySchema = z.object({
  items: z.array(z.object({
    action: z.string(),
    actorId: z.uuid(),
    id: z.uuid(),
    reason: z.string().nullable().optional(),
    result: z.string(),
    timestamp: z.string(),
  })),
  page: z.number().int().nonnegative(),
  pageSize: z.number().int().nonnegative(),
  totalCount: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
});

export const adminOrganizationReasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, {
      error: () => pickLocaleText("Vui lòng nhập lý do.", "Please enter a reason."),
    })
    .max(500, {
      error: () =>
        pickLocaleText(
          "Lý do tối đa 500 ký tự.",
          "Reason must be at most 500 characters.",
        ),
    }),
});
