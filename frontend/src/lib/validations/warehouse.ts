import { z } from "zod";

import { pickLocaleText } from "../../i18n/pure.ts";
import { VIETNAM_PROVINCES } from "../locations/vietnam-divisions.ts";

const latitudeSchema = z
  .number({
    error: () =>
      pickLocaleText("Vui lòng nhập vĩ độ hợp lệ.", "Please enter a valid latitude."),
  })
  .min(-90, {
    error: () =>
      pickLocaleText(
        "Vĩ độ phải từ -90 đến 90.",
        "Latitude must be between -90 and 90.",
      ),
  })
  .max(90, {
    error: () =>
      pickLocaleText(
        "Vĩ độ phải từ -90 đến 90.",
        "Latitude must be between -90 and 90.",
      ),
  });
const longitudeSchema = z
  .number({
    error: () =>
      pickLocaleText(
        "Vui lòng nhập kinh độ hợp lệ.",
        "Please enter a valid longitude.",
      ),
  })
  .min(-180, {
    error: () =>
      pickLocaleText(
        "Kinh độ phải từ -180 đến 180.",
        "Longitude must be between -180 and 180.",
      ),
  })
  .max(180, {
    error: () =>
      pickLocaleText(
        "Kinh độ phải từ -180 đến 180.",
        "Longitude must be between -180 and 180.",
      ),
  });

export const warehouseRequestSchema = z
  .object({
    addressDetail: z
      .string()
      .trim()
      .min(1, {
        error: () =>
          pickLocaleText(
            "Vui lòng nhập địa chỉ chi tiết.",
            "Please enter a detailed address.",
          ),
      })
      .max(500, {
        error: () =>
          pickLocaleText(
            "Địa chỉ chi tiết tối đa 500 ký tự.",
            "Detailed address must be at most 500 characters.",
          ),
      }),
    provinceCode: z.string().min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng chọn tỉnh/thành phố.",
          "Please select a province/city.",
        ),
    }),
    wardCode: z.string().min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng chọn phường/xã.",
          "Please select a ward/commune.",
        ),
    }),
    latitude: latitudeSchema.nullable(),
    longitude: longitudeSchema.nullable(),
    initializeOnly: z.boolean().optional(),
    expectedVersion: z.number().int().nonnegative().optional(),
  })
  .superRefine((value, context) => {
    if ((value.latitude == null) !== (value.longitude == null)) {
      context.addIssue({
        code: "custom",
        path: ["latitude"],
        message: pickLocaleText(
          "Vui lòng nhập đủ cặp tọa độ.",
          "Please enter both latitude and longitude.",
        ),
      });
    }
    const province = VIETNAM_PROVINCES.find((item) => item.code === value.provinceCode);
    if (!province) {
      context.addIssue({
        code: "custom",
        path: ["provinceCode"],
        message: pickLocaleText(
          "Vui lòng chọn tỉnh/thành phố hợp lệ.",
          "Please select a valid province/city.",
        ),
      });
    } else if (!province.wards.some((ward) => ward.code === value.wardCode)) {
      context.addIssue({
        code: "custom",
        path: ["wardCode"],
        message: pickLocaleText(
          "Vui lòng chọn phường/xã thuộc tỉnh/thành phố đã chọn.",
          "Please select a ward/commune belonging to the selected province/city.",
        ),
      });
    }
  });

// Keep blank coordinates distinct from the valid numeric value zero.
export const warehouseFormSchema = z.object({
  addressDetail: z.string(),
  provinceCode: z.string(),
  wardCode: z.string(),
  latitude: z.string().trim().transform((value) => value ? Number(value) : null).pipe(latitudeSchema.nullable()),
  longitude: z.string().trim().transform((value) => value ? Number(value) : null).pipe(longitudeSchema.nullable()),
}).pipe(warehouseRequestSchema);

export const warehouseResponseSchema = z.object({
  ownerUserId: z.string().min(1),
  addressDetail: z.string().nullable(),
  provinceCode: z.string().nullable(),
  provinceName: z.string().nullable(),
  wardCode: z.string().nullable(),
  wardName: z.string().nullable(),
  latitude: latitudeSchema.nullable(),
  longitude: longitudeSchema.nullable(),
  hasValidAddress: z.boolean(),
  updatedAt: z.string().nullable(),
  version: z.number().int().nonnegative(),
});

export type Warehouse = z.infer<typeof warehouseResponseSchema>;
export type WarehouseRequest = z.infer<typeof warehouseRequestSchema>;
export type WarehouseFormValues = z.input<typeof warehouseFormSchema>;

export const deliveryZoneSchema = z
  .object({
    provinceCode: z.string().trim().min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng chọn tỉnh/thành phố.",
          "Please select a province/city.",
        ),
    }),
    provinceName: z.string().nullable().optional(),
    wardCode: z.string().trim().nullable().optional(),
    wardName: z.string().nullable().optional(),
    deliveryFeeVnd: z
      .number({
        error: () =>
          pickLocaleText(
            "Phí giao hàng phải là số nguyên VND >= 0.",
            "Delivery fee must be a whole VND number >= 0.",
          ),
      })
      .int({
        error: () =>
          pickLocaleText(
            "Phí giao hàng phải là số nguyên.",
            "Delivery fee must be an integer.",
          ),
      })
      .nonnegative({
        error: () =>
          pickLocaleText("Phí giao hàng phải >= 0.", "Delivery fee must be >= 0."),
      }),
    returnFeeVnd: z
      .number({
        error: () =>
          pickLocaleText(
            "Phí thu hồi phải là số nguyên VND >= 0.",
            "Return fee must be a whole VND number >= 0.",
          ),
      })
      .int({
        error: () =>
          pickLocaleText(
            "Phí thu hồi phải là số nguyên.",
            "Return fee must be an integer.",
          ),
      })
      .nonnegative({
        error: () =>
          pickLocaleText("Phí thu hồi phải >= 0.", "Return fee must be >= 0."),
      }),
  })
  .superRefine((val, ctx) => {
    const province = VIETNAM_PROVINCES.find((p) => p.code === val.provinceCode);
    if (!province) {
      ctx.addIssue({
        code: "custom",
        path: ["provinceCode"],
        message: pickLocaleText(
          "Mã tỉnh/thành phố không hợp lệ.",
          "Invalid province/city code.",
        ),
      });
    } else if (val.wardCode && !province.wards.some((w) => w.code === val.wardCode)) {
      ctx.addIssue({
        code: "custom",
        path: ["wardCode"],
        message: pickLocaleText(
          "Phường/xã không thuộc tỉnh/thành phố đã chọn.",
          "Ward/commune does not belong to the selected province/city.",
        ),
      });
    }
  });

const timeStringRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const operatingHoursSchema = z
  .object({
    openTime: z.string().trim().regex(timeStringRegex, {
      error: () =>
        pickLocaleText(
          "Giờ mở cửa phải theo định dạng HH:mm (ví dụ 08:00).",
          "Opening time must be in HH:mm format (e.g., 08:00).",
        ),
    }),
    closeTime: z.string().trim().regex(timeStringRegex, {
      error: () =>
        pickLocaleText(
          "Giờ đóng cửa phải theo định dạng HH:mm (ví dụ 18:00).",
          "Closing time must be in HH:mm format (e.g., 18:00).",
        ),
    }),
    closedDays: z.array(z.number().int().min(0).max(6)).default([]),
  })
  .superRefine((val, ctx) => {
    if (val.openTime >= val.closeTime) {
      ctx.addIssue({
        code: "custom",
        path: ["openTime"],
        message: pickLocaleText(
          "Giờ mở cửa phải trước giờ đóng cửa.",
          "Opening time must be before closing time.",
        ),
      });
    }
    const unique = new Set(val.closedDays);
    if (unique.size !== val.closedDays.length) {
      ctx.addIssue({
        code: "custom",
        path: ["closedDays"],
        message: pickLocaleText(
          "Ngày nghỉ không được trùng lặp.",
          "Closed days cannot contain duplicates.",
        ),
      });
    }
  });

export const updateWarehouseDeliveryPolicyRequestSchema = z
  .object({
    isPickupEnabled: z.boolean(),
    operatingHours: operatingHoursSchema,
    deliveryZones: z.array(deliveryZoneSchema).default([]),
    expectedVersion: z.number().int().nonnegative().optional(),
  })
  .superRefine((val, ctx) => {
    const seen = new Set<string>();
    val.deliveryZones.forEach((zone, index) => {
      const key = `${zone.provinceCode}:${zone.wardCode ?? ""}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["deliveryZones", index],
          message: pickLocaleText(
            "Vùng giao hàng bị trùng lặp.",
            "Duplicate delivery zone.",
          ),
        });
      }
      seen.add(key);
    });
  });

export const warehouseDeliveryPolicyResponseSchema = z.object({
  supplierId: z.string().min(1),
  isPickupEnabled: z.boolean(),
  warehouseAddress: z.object({
    addressDetail: z.string().nullable().optional(),
    provinceCode: z.string().nullable().optional(),
    provinceName: z.string().nullable().optional(),
    wardCode: z.string().nullable().optional(),
    wardName: z.string().nullable().optional(),
  }).nullable().optional(),
  operatingHours: operatingHoursSchema,
  deliveryZones: z.array(deliveryZoneSchema),
});

export type DeliveryZone = z.infer<typeof deliveryZoneSchema>;
export type OperatingHours = z.infer<typeof operatingHoursSchema>;
export type UpdateWarehouseDeliveryPolicyRequest = z.infer<typeof updateWarehouseDeliveryPolicyRequestSchema>;
export type WarehouseDeliveryPolicyFormInput = z.input<typeof updateWarehouseDeliveryPolicyRequestSchema>;
export type WarehouseDeliveryPolicy = z.infer<typeof warehouseDeliveryPolicyResponseSchema>;
