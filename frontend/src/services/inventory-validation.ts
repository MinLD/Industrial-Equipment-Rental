import "server-only";

import { z } from "zod";
import type { AppLocale } from "@/i18n/locales";
import { pickLocaleText } from "@/i18n/pure";
import { createEquipmentListingRequestSchema } from "@/lib/validations/inventory-product";
import { ApiInputError } from "@/services/api-error";

export function parseInventoryRequest<T>(
  schema: z.ZodType<T>,
  request: unknown,
  locale?: AppLocale,
): T {
  const parsed = schema.safeParse(request);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".");
      fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
    }
    throw new ApiInputError(
      pickLocaleText(
        "Vui lòng kiểm tra thông tin sản phẩm.",
        "Please check the product information.",
        locale,
      ),
      fieldErrors,
    );
  }
  return parsed.data;
}

export function assertInventoryId(id: string, locale?: AppLocale) {
  parseInventoryRequest(
    createEquipmentListingRequestSchema.shape.equipmentTypeId,
    id,
    locale,
  );
}
