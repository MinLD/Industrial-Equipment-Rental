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

export const catalogBrandFormSchema = z.object({
  code: z.string().trim().min(1, {
    error: () =>
      pickLocaleText("Vui lòng nhập mã thương hiệu.", "Please enter a brand code."),
  }),
  logoMediaId: optionalUuidSchema,
  name: z.string().trim().min(1, {
    error: () =>
      pickLocaleText("Vui lòng nhập tên thương hiệu.", "Please enter a brand name."),
  }),
});

export type CatalogBrandFormValues = z.infer<typeof catalogBrandFormSchema>;
