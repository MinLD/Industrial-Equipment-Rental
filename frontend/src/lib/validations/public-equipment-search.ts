import { z } from "zod";

import { pickLocaleText } from "../../i18n/pure.ts";
import { ApiInputError } from "@/services/api-error";
import { PUBLIC_EQUIPMENT_LISTING_SORTS } from "@/types/inventory";
import type { PublicEquipmentListingListParams } from "@/types/inventory";
import { VIETNAM_PROVINCES } from "@/lib/locations/vietnam-divisions";

const specFilterSchema = z
  .object({
    field: z.string().trim().min(1, {
      error: () =>
        pickLocaleText(
          "Thông số cần lọc không được để trống.",
          "Filter specification field cannot be empty.",
        ),
    }),
    operator: z.enum(["eq", "gt", "gte", "lt", "lte"]),
    value: z.union([z.string(), z.number(), z.boolean()]),
  })
  .refine(
    (filter) => filter.operator === "eq" || typeof filter.value === "number",
    {
      error: () =>
        pickLocaleText(
          "Phép so sánh lớn hơn hoặc nhỏ hơn cần một giá trị số.",
          "Greater-than or less-than comparison requires a numeric value.",
        ),
    },
  );

const serializedSpecFiltersSchema = z
  .string()
  .transform((value, context): unknown => {
    try {
      return JSON.parse(value);
    } catch {
      context.addIssue({
        code: "custom",
        message: pickLocaleText(
          "Bộ lọc thông số phải là JSON hợp lệ.",
          "Specification filters must be valid JSON.",
        ),
      });
      return z.NEVER;
    }
  })
  .pipe(z.array(specFilterSchema))
  .transform((filters) => JSON.stringify(filters));

export const publicEquipmentListingListParamsSchema = z
  .object({
    categoryId: z.uuid().optional(),
    equipmentTypeId: z.uuid().optional(),
    brandId: z.uuid().optional(),
    provinceCode: z
      .string()
      .regex(/^\d{2}$/, {
        error: () =>
          pickLocaleText(
            "Mã tỉnh / thành phố không hợp lệ.",
            "Invalid province/city code.",
          ),
      })
      .optional(),
    wardCode: z
      .string()
      .regex(/^\d{5}$/, {
        error: () =>
          pickLocaleText(
            "Mã phường / xã không hợp lệ.",
            "Invalid ward/commune code.",
          ),
      })
      .optional(),
    q: z
      .string()
      .trim()
      .max(200, {
        error: () =>
          pickLocaleText(
            "Từ khóa tìm kiếm tối đa 200 ký tự.",
            "Search query must be at most 200 characters.",
          ),
      })
      .optional(),
    sort: z
      .enum(PUBLIC_EQUIPMENT_LISTING_SORTS, {
        error: () =>
          pickLocaleText("Kiểu sắp xếp không hợp lệ.", "Invalid sort option."),
      })
      .optional(),
    filters: serializedSpecFiltersSchema.optional(),
    from: z.iso
      .date({
        error: () =>
          pickLocaleText(
            "Ngày bắt đầu phải theo định dạng YYYY-MM-DD hợp lệ.",
            "Start date must be a valid YYYY-MM-DD date.",
          ),
      })
      .optional(),
    to: z.iso
      .date({
        error: () =>
          pickLocaleText(
            "Ngày kết thúc phải theo định dạng YYYY-MM-DD hợp lệ.",
            "End date must be a valid YYYY-MM-DD date.",
          ),
      })
      .optional(),
    requestedQuantity: z
      .number()
      .int({
        error: () =>
          pickLocaleText(
            "Số lượng cần thuê phải là số nguyên.",
            "Requested quantity must be an integer.",
          ),
      })
      .positive({
        error: () =>
          pickLocaleText(
            "Số lượng cần thuê phải là số nguyên từ 1 trở lên.",
            "Requested quantity must be an integer of at least 1.",
          ),
      })
      .optional(),
    page: z.number().int().positive().default(1),
    pageSize: z
      .number()
      .int()
      .positive()
      .max(100, {
        error: () =>
          pickLocaleText(
            "Mỗi trang tối đa 100 sản phẩm.",
            "Maximum 100 products per page.",
          ),
      })
      .default(20),
  })
  .superRefine((params, context) => {
    const province = VIETNAM_PROVINCES.find((item) => item.code === params.provinceCode);
    if (params.provinceCode && !province) {
      context.addIssue({
        code: "custom",
        path: ["provinceCode"],
        message: pickLocaleText(
          "Tỉnh / thành phố không hợp lệ.",
          "Invalid province/city.",
        ),
      });
    }
    if (params.wardCode && !province?.wards.some((ward) => ward.code === params.wardCode)) {
      context.addIssue({
        code: "custom",
        path: ["wardCode"],
        message: pickLocaleText(
          "Vui lòng chọn phường / xã thuộc tỉnh / thành phố đã chọn.",
          "Please select a ward/commune belonging to the selected province/city.",
        ),
      });
    }
    if (Boolean(params.from) !== Boolean(params.to)) {
      context.addIssue({
        code: "custom",
        path: [params.from ? "to" : "from"],
        message: pickLocaleText(
          "Vui lòng nhập cả ngày bắt đầu và ngày kết thúc thuê.",
          "Please enter both rental start date and end date.",
        ),
      });
    }
    if (params.requestedQuantity !== undefined && (!params.from || !params.to)) {
      context.addIssue({
        code: "custom",
        path: ["requestedQuantity"],
        message: pickLocaleText(
          "Lọc theo số lượng cần có cả ngày bắt đầu và ngày kết thúc thuê.",
          "Filtering by quantity requires both rental start date and end date.",
        ),
      });
    }
    if (params.from && params.to && params.to < params.from) {
      context.addIssue({
        code: "custom",
        path: ["to"],
        message: pickLocaleText(
          "Ngày kết thúc phải từ ngày bắt đầu trở đi.",
          "End date must be on or after the start date.",
        ),
      });
    }
  });

export function parsePublicEquipmentListingListParams(
  params: PublicEquipmentListingListParams,
) {
  const result = publicEquipmentListingListParamsSchema.safeParse(params);
  if (result.success) return result.data;
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of result.error.issues) {
    const field = issue.path.join(".");
    fieldErrors[field] = [...(fieldErrors[field] ?? []), issue.message];
  }
  throw new ApiInputError(
    result.error.issues[0]?.message ??
      pickLocaleText("Bộ lọc tìm kiếm không hợp lệ.", "Invalid search filters."),
    fieldErrors,
  );
}
