import { z } from "zod";

import { CALENDAR_BLOCK_REASONS } from "../../config/inventory.ts";
import { pickLocaleText } from "../../i18n/pure.ts";
import type { CatalogSpecField } from "../../types/catalog.ts";
import { validateSpecificationValue } from "./catalog-spec-values.ts";

const uuidSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, {
    error: () =>
      pickLocaleText(
        "Vui lòng chọn một giá trị hợp lệ.",
        "Please select a valid value.",
      ),
  });
const rateInputSchema = z
  .string()
  .trim()
  .refine(
    (value) => !value || (Number.isFinite(Number(value)) && Number(value) >= 0),
    {
      error: () =>
        pickLocaleText(
          "Giá thuê phải là số từ 0 trở lên.",
          "Rental rate must be a number of 0 or greater.",
        ),
    },
  );

const depositInputSchema = z
  .string()
  .trim()
  .refine(
    (value) => !value || (Number.isFinite(Number(value)) && Number(value) >= 0),
    {
      error: () =>
        pickLocaleText(
          "Tiền cọc phải là số từ 0 trở lên.",
          "Deposit amount must be a number of 0 or greater.",
        ),
    },
  );

const manufactureYearInputSchema = z
  .string()
  .trim()
  .refine(
    (value) => {
      if (!value) return true;
      if (!/^\d{4}$/.test(value)) return false;
      const year = Number(value);
      const currentYear = new Date().getFullYear();
      return year >= 1900 && year <= currentYear + 1;
    },
    {
      error: () =>
        pickLocaleText(
          "Năm sản xuất không hợp lệ.",
          "Invalid manufacture year.",
        ),
    },
  );
const manufactureYearRequestSchema = z
  .number()
  .int()
  .min(1)
  .max(9999)
  .nullable();

export const productCreateFormSchema = z.object({
  equipmentTypeId: uuidSchema,
  brandId: uuidSchema,
  name: z
    .string()
    .trim()
    .min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng nhập tên sản phẩm.",
          "Please enter a product name.",
        ),
    }),
  description: z.string().trim(),
  model: z
    .string()
    .trim()
    .min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng nhập model sản phẩm.",
          "Please enter a product model.",
        ),
    }),
  serialNumber: z
    .string()
    .trim()
    .max(100, {
      error: () =>
        pickLocaleText(
          "Số serial không được quá 100 ký tự.",
          "Serial number must not exceed 100 characters.",
        ),
    }),
  manufactureYear: manufactureYearInputSchema,
  mediaIds: z.array(uuidSchema).max(10, {
    error: () =>
      pickLocaleText("Tối đa 10 ảnh sản phẩm.", "Maximum 10 product images."),
  }),
  dailyRate: rateInputSchema,
  weeklyRate: rateInputSchema,
  monthlyRate: rateInputSchema,
  depositAmount: depositInputSchema,
  thumbnailMediaId: z.string().trim(),
  specInputs: z.array(z.union([z.string(), z.boolean()])),
});

export type ProductCreateFormValues = z.infer<typeof productCreateFormSchema>;

export function getProductCreateFormSchema(fields: CatalogSpecField[]) {
  return productCreateFormSchema.superRefine((values, context) => {
    fields.forEach((field, index) => {
      const message = validateSpecificationValue(
        field,
        values.specInputs[index],
      );
      if (message) {
        context.addIssue({
          code: "custom",
          path: ["specInputs", index],
          message,
        });
      }
    });
  });
}

export const createEquipmentListingRequestSchema = z.object({
  equipmentTypeId: uuidSchema,
  brandId: uuidSchema,
  name: productCreateFormSchema.shape.name,
  description: productCreateFormSchema.shape.description.nullable(),
  model: z
    .string()
    .trim()
    .min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng nhập model sản phẩm.",
          "Please enter a product model.",
        ),
    }),
  serialNumber: z.string().trim().max(100).nullable().optional(),
  manufactureYear: manufactureYearRequestSchema,
  mediaIds: z.array(uuidSchema).max(10),
  schemaVersion: z
    .number()
    .int()
    .positive({
      error: () =>
        pickLocaleText(
          "Phiên bản thông số không hợp lệ.",
          "Invalid specification schema version.",
        ),
    }),
  specValues: z.record(
    z.string(),
    z.union([z.string(), z.number(), z.boolean()]),
  ),
  rentalRate: z
    .object({
      dailyRate: z.number().min(0),
      weeklyRate: z.number().min(0),
      monthlyRate: z.number().min(0),
      currency: z.literal("VND"),
    })
    .nullable()
    .optional(),
  depositAmount: z
    .number()
    .min(0, {
      error: () =>
        pickLocaleText(
          "Tiền cọc phải là số từ 0 trở lên.",
          "Deposit amount must be a number of 0 or greater.",
        ),
    })
    .optional(),
  thumbnailMediaId: uuidSchema.nullable(),
});

export const productInformationFormSchema = productCreateFormSchema
  .pick({
    brandId: true,
    name: true,
    description: true,
    model: true,
    manufactureYear: true,
    mediaIds: true,
    thumbnailMediaId: true,
  })
  .extend({
    status: z.enum(["1", "2", "3"], {
      error: () =>
        pickLocaleText(
          "Vui lòng chọn trạng thái hợp lệ.",
          "Please select a valid status.",
        ),
    }),
  });

export type ProductInformationFormValues = z.infer<
  typeof productInformationFormSchema
>;

export type ProductSpecificationFormValues = {
  specInputs: ProductCreateFormValues["specInputs"];
};

export function getProductSpecificationFormSchema(fields: CatalogSpecField[]) {
  return productCreateFormSchema
    .pick({ specInputs: true })
    .superRefine((values, context) => {
      fields.forEach((field, index) => {
        const message = validateSpecificationValue(
          field,
          values.specInputs[index],
        );
        if (message)
          context.addIssue({
            code: "custom",
            path: ["specInputs", index],
            message,
          });
      });
    });
}

export const productRentalRateFormSchema = productCreateFormSchema.pick({
  dailyRate: true,
  weeklyRate: true,
  monthlyRate: true,
  depositAmount: true,
});
export type ProductRentalRateFormValues = z.infer<
  typeof productRentalRateFormSchema
>;
export const equipmentListingRentalRateSchema =
  createEquipmentListingRequestSchema.shape.rentalRate;
export const updateEquipmentListingRequestSchema =
  createEquipmentListingRequestSchema
    .pick({
      brandId: true,
      name: true,
      description: true,
      model: true,
      manufactureYear: true,
      mediaIds: true,
      thumbnailMediaId: true,
      schemaVersion: true,
      specValues: true,
      depositAmount: true,
    })
    .partial()
    .extend({
      status: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    })
    .refine(
      (request) =>
        (request.specValues === undefined) ===
        (request.schemaVersion === undefined),
      {
        error: () =>
          pickLocaleText(
            "Thông số kỹ thuật phải đi kèm phiên bản schema.",
            "Specifications must include a schema version.",
          ),
      },
    );

const requiredAssetSerialSchema =
  productCreateFormSchema.shape.serialNumber.min(1, {
    error: () =>
      pickLocaleText(
        "Vui lòng nhập số serial.",
        "Please enter a serial number.",
      ),
  });
export const createInventoryAssetRequestSchema = z.object({
  serialNumber: requiredAssetSerialSchema,
});
export const updateInventoryAssetRequestSchema = z.object({
  serialNumber: z.string().trim().max(100).nullable().optional(),
  manufactureYear: manufactureYearRequestSchema.optional(),
});
export const inventoryAssetCreateFormSchema = z.object({
  serialNumber: requiredAssetSerialSchema,
});
export type InventoryAssetCreateFormValues = z.infer<
  typeof inventoryAssetCreateFormSchema
>;

export const inventoryAssetEditFormSchema = z.object({
  serialNumber: productCreateFormSchema.shape.serialNumber,
  manufactureYear: manufactureYearInputSchema,
});
export type InventoryAssetEditFormValues = z.infer<
  typeof inventoryAssetEditFormSchema
>;

export const inventoryAssetFormSchema = z.object({
  serialNumber: productCreateFormSchema.shape.serialNumber,
  manufactureYear: manufactureYearInputSchema.optional().or(z.literal("")),
});
export type InventoryAssetFormValues = z.infer<typeof inventoryAssetFormSchema>;

export const inventoryAssetBookingsFormSchema = z.object({
  acceptingBookings: z.boolean(),
  reason: z.string().trim(),
});
export type InventoryAssetBookingsFormValues = z.infer<
  typeof inventoryAssetBookingsFormSchema
>;
export const updateInventoryAssetBookingsRequestSchema =
  inventoryAssetBookingsFormSchema.extend({
    reason: inventoryAssetBookingsFormSchema.shape.reason.nullable(),
  });

const calendarBlockDates = {
  startDate: z.iso.date({
    error: () =>
      pickLocaleText(
        "Vui lòng chọn ngày bắt đầu hợp lệ.",
        "Please select a valid start date.",
      ),
  }),
  endDate: z.iso.date({
    error: () =>
      pickLocaleText(
        "Vui lòng chọn ngày kết thúc hợp lệ.",
        "Please select a valid end date.",
      ),
  }),
};
export const inventoryCalendarBlockFormSchema = z
  .object({
    ...calendarBlockDates,
    reason: z
      .string()
      .refine(
        (value) => z.enum(CALENDAR_BLOCK_REASONS).safeParse(value).success,
        {
          error: () =>
            pickLocaleText(
              "Vui lòng chọn lý do chặn lịch.",
              "Please select a calendar block reason.",
            ),
        },
      ),
    note: z.string().trim().max(500),
  })
  .refine((values) => values.endDate >= values.startDate, {
    error: () =>
      pickLocaleText(
        "Ngày kết thúc phải từ ngày bắt đầu trở đi.",
        "End date must be on or after the start date.",
      ),
    path: ["endDate"],
  });
export type InventoryCalendarBlockFormValues = z.infer<
  typeof inventoryCalendarBlockFormSchema
>;
export const createInventoryCalendarBlockRequestSchema = z
  .object({
    ...calendarBlockDates,
    reason: z.enum(CALENDAR_BLOCK_REASONS),
    note: z.string().trim().max(500).nullable(),
  })
  .refine((values) => values.endDate >= values.startDate, {
    error: () =>
      pickLocaleText(
        "Ngày kết thúc phải từ ngày bắt đầu trở đi.",
        "End date must be on or after the start date.",
      ),
    path: ["endDate"],
  });
