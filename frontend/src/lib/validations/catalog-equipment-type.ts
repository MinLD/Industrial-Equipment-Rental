import { z } from "zod";

import { pickLocaleText } from "../../i18n/pure.ts";
import { catalogSpecFieldsFormSchema } from "./catalog-spec-schema";

const uuidSchema = z
  .string()
  .trim()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    {
      error: () => pickLocaleText("ID không hợp lệ.", "Invalid ID."),
    },
  );

export const catalogEquipmentTypeMediaFormSchema = z.object({
  displayOrder: z
    .number()
    .int({
      error: () =>
        pickLocaleText(
          "Thứ tự ảnh phải là số nguyên.",
          "Image display order must be an integer.",
        ),
    })
    .min(0, {
      error: () =>
        pickLocaleText(
          "Thứ tự ảnh phải từ 0 trở lên.",
          "Image display order must be 0 or greater.",
        ),
    })
    .max(2147483647, {
      error: () =>
        pickLocaleText(
          "Thứ tự ảnh không được vượt quá 2147483647.",
          "Image display order must not exceed 2,147,483,647.",
        ),
    }),
  isThumbnail: z.boolean(),
  mediaId: uuidSchema,
  url: z.string().optional(),
});

export const catalogEquipmentTypeFormSchema = z.object({
  categoryIds: z
    .array(uuidSchema)
    .min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng chọn ít nhất một danh mục.",
          "Please select at least one category.",
        ),
    }),
  code: z.string().trim().min(1, {
    error: () =>
      pickLocaleText(
        "Vui lòng nhập code loại thiết bị.",
        "Please enter an equipment type code.",
      ),
  }),
  description: z
    .string()
    .trim()
    .max(2000, {
      error: () =>
        pickLocaleText(
          "Mô tả loại thiết bị không được quá 2000 ký tự.",
          "Equipment type description must not exceed 2,000 characters.",
        ),
    })
    .optional(),
  media: z.array(catalogEquipmentTypeMediaFormSchema),
  name: z.string().trim().min(1, {
    error: () =>
      pickLocaleText(
        "Vui lòng nhập tên loại thiết bị.",
        "Please enter an equipment type name.",
      ),
  }),
  fields: catalogSpecFieldsFormSchema,
});

export const catalogEquipmentTypeCreateFormSchema =
  catalogEquipmentTypeFormSchema.extend({
    fields: catalogSpecFieldsFormSchema.min(1, {
      error: () =>
        pickLocaleText(
          "Thêm ít nhất một thông số.",
          "Add at least one specification.",
        ),
    }),
  });

export type CatalogEquipmentTypeFormMedia = z.infer<
  typeof catalogEquipmentTypeMediaFormSchema
>;

export type CatalogEquipmentTypeFormValues = z.infer<
  typeof catalogEquipmentTypeFormSchema
>;
