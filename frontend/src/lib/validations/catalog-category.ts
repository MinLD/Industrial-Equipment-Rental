import { z } from "zod";
import { pickLocaleText } from "../../i18n/pure.ts";

const optionalUuidSchema = z
  .string()
  .trim()
  .optional()
  .refine(
    (value) =>
      !value ||
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        value,
      ),
    {
      error: () =>
        pickLocaleText(
          "Media ID phải là UUID hợp lệ.",
          "Media ID must be a valid UUID.",
        ),
    },
  );

export const catalogCategoryFormSchema = z.object({
  description: z
    .string()
    .trim()
    .max(2000, {
      error: () =>
        pickLocaleText(
          "Mô tả danh mục không được quá 2000 ký tự.",
          "Category description must not exceed 2,000 characters.",
        ),
    })
    .optional(),
  imageMediaId: optionalUuidSchema,
  isActive: z.boolean().optional(),
  name: z.string().trim().min(1, {
    error: () =>
      pickLocaleText("Vui lòng nhập tên danh mục.", "Please enter a category name."),
  }),
});

export type CatalogCategoryFormValues = z.infer<
  typeof catalogCategoryFormSchema
>;
