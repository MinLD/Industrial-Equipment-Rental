import { z } from "zod";
import { CALENDAR_BLOCK_REASONS } from "../../config/inventory.ts";

const id = z.uuid();
const date = z.iso.date();
const status = z.union([z.string(), z.number()]);
export const ownerCalendarCountsSchema = z
  .object({
    total: z.number().int().nonnegative(),
    available: z.number().int().nonnegative(),
    rental: z.number().int().nonnegative(),
    blocked: z.number().int().nonnegative(),
    unavailable: z.number().int().nonnegative(),
  })
  .refine(
    (counts) =>
      counts.total ===
      counts.available + counts.rental + counts.blocked + counts.unavailable,
    { message: "Calendar counts must partition the total." },
  );
export const ownerCalendarDaySchema = z.object({
  date,
  counts: ownerCalendarCountsSchema,
});
export const ownerCalendarOrderSchema = z.object({
  allocationId: id,
  assetId: id,
  subOrderId: id,
  subOrderCode: z.string(),
  rentalItemId: id,
  assignmentId: id,
  itemStatus: status,
  subOrderStatus: status,
});
export const ownerCalendarEntrySchema = z
  .object({
    id,
    assetId: id,
    type: z.enum(["Allocated", "Held", "CalendarBlock"]),
    startDate: date,
    endDate: date.nullable(),
    reason: z.enum(CALENDAR_BLOCK_REASONS).nullish(),
    note: z.string().nullish(),
    version: z.number().int().min(0).max(4294967295).nullish(),
    updatedAt: z.string().nullish(),
    holdExpiresAt: z.string().nullish(),
    allocationId: id.nullish(),
    order: ownerCalendarOrderSchema.nullish(),
  })
  .superRefine((entry, ctx) => {
    if (entry.endDate !== null && entry.endDate < entry.startDate)
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "Invalid calendar interval.",
      });
    if (
      entry.type === "CalendarBlock" &&
      (!entry.reason || entry.version == null || !entry.endDate)
    )
      ctx.addIssue({
        code: "custom",
        message: "Calendar block requires reason, endDate and version.",
      });
  });
export const ownerCalendarAssetSchema = z.object({
  assetId: id,
  listingId: id,
  assetCode: z.string(),
  serialNumber: z.string().nullable(),
  acceptingBookings: z.boolean(),
  suspensionReason: z.string().nullable(),
});
export const ownerCalendarListingSchema = z.object({
  listingId: id,
  name: z.string(),
  model: z.string(),
  equipmentTypeId: id,
  thumbnailMediaId: id.nullable(),
  status,
  totalAssetCount: z.number().int().nonnegative(),
  matchedAssetCount: z.number().int().nonnegative(),
  pageAssetCount: z.number().int().nonnegative(),
});
export const ownerUpcomingItemSchema = z.object({
  id,
  assetId: id,
  listingId: id,
  listingName: z.string(),
  assetCode: z.string(),
  startDate: date,
  endDate: date,
  type: z.enum(["Allocated", "CalendarBlock"]),
  order: ownerCalendarOrderSchema.nullable(),
});
export const ownerUpcomingSchema = z.object({
  totalCount: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().min(1).max(100),
  items: z.array(ownerUpcomingItemSchema),
  orderMetadataComplete: z.boolean(),
});
export const ownerCalendarResponseSchema = z
  .object({
    from: date,
    to: date,
    snapshotDate: date,
    page: z.number().int().positive(),
    pageSize: z.number().int().min(1).max(100),
    totalCount: z.number().int().nonnegative(),
    statistics: ownerCalendarCountsSchema,
    days: z.array(ownerCalendarDaySchema),
    groups: z.array(
      z.object({
        listing: ownerCalendarListingSchema,
        assets: z.array(
          z.object({
            asset: ownerCalendarAssetSchema,
            entries: z.array(ownerCalendarEntrySchema),
          }),
        ),
        thumbnailUrl: z.string().nullable(),
        categoryIds: z.array(id).nullable(),
      }),
    ),
    upcoming: ownerUpcomingSchema,
    orderMetadataComplete: z.boolean(),
  })
  .superRefine((data, ctx) => {
    const invalid = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    if (data.to < data.from) invalid("Invalid calendar window.");
    const seenAssets = new Set<string>();
    const seenListings = new Set<string>();
    for (const group of data.groups) {
      const listing = group.listing;
      if (
        seenListings.has(listing.listingId) ||
        listing.pageAssetCount !== group.assets.length ||
        listing.pageAssetCount > listing.matchedAssetCount ||
        listing.matchedAssetCount > listing.totalAssetCount
      )
        invalid("Invalid listing counts.");
      seenListings.add(listing.listingId);
      for (const { asset, entries } of group.assets) {
        if (
          seenAssets.has(asset.assetId) ||
          asset.listingId !== listing.listingId ||
          entries.some(
            (entry) =>
              entry.assetId !== asset.assetId ||
              (entry.order && entry.order.assetId !== asset.assetId),
          )
        )
          invalid("Invalid calendar asset association.");
        seenAssets.add(asset.assetId);
      }
    }
    if (
      seenAssets.size > data.pageSize ||
      data.groups.reduce(
        (total, group) => total + group.listing.matchedAssetCount,
        0,
      ) !== data.totalCount
    )
      invalid("Invalid calendar pagination.");
  });
export const ownerCalendarQuerySchema = z
  .object({
    from: date,
    to: date,
    snapshotDate: date,
    listingId: id.optional(),
    equipmentTypeId: id.optional(),
    categoryId: id.optional(),
    q: z.string().trim().max(200).optional(),
    status: z
      .enum(["Available", "Rental", "Blocked", "Unavailable"])
      .optional(),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1).max(100),
  })
  .refine((value) => value.from <= value.to, {
    path: ["to"],
    message: "Invalid calendar range.",
  });
export const ownerCalendarBlockSchema = z.object({
  id,
  assetId: id,
  startDate: date,
  endDate: date,
  reason: z.enum(CALENDAR_BLOCK_REASONS),
  note: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string().nullable(),
  version: z.number().int().min(0).max(4294967295),
});
export const updateOwnerCalendarBlockSchema = z
  .object({
    startDate: date,
    endDate: date,
    reason: z.enum(CALENDAR_BLOCK_REASONS),
    note: z.string().trim().max(500).nullable(),
    expectedVersion: z.number().int().min(0).max(4294967295),
  })
  .refine((value) => value.startDate <= value.endDate, {
    path: ["endDate"],
    message: "Invalid calendar range.",
  });

export type OwnerCalendarQuery = z.infer<typeof ownerCalendarQuerySchema>;
export type OwnerCalendarResponse = z.infer<typeof ownerCalendarResponseSchema>;
export type OwnerUpcomingResponse = z.infer<typeof ownerUpcomingSchema>;
export type OwnerUpcomingItem = z.infer<typeof ownerUpcomingItemSchema>;
export type OwnerCalendarEntry = z.infer<typeof ownerCalendarEntrySchema>;
export type OwnerCalendarOrder = z.infer<typeof ownerCalendarOrderSchema>;
export type OwnerCalendarCounts = z.infer<typeof ownerCalendarCountsSchema>;
export type UpdateOwnerCalendarBlock = z.infer<
  typeof updateOwnerCalendarBlockSchema
>;
