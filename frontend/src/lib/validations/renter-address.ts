import { z } from "zod";
import { pickLocaleText } from "../../i18n/pure.ts";
import { VIETNAM_PROVINCES } from "../locations/vietnam-divisions.ts";

export const renterAddressSchema = z
  .object({
    province: z
      .string()
      .trim()
      .min(1, {
        error: () =>
          pickLocaleText(
            "Vui lòng chọn tỉnh / thành phố.",
            "Please select a province/city.",
          ),
      })
      .max(100, {
        error: () =>
          pickLocaleText(
            "Tỉnh / thành phố không được quá 100 ký tự.",
            "Province/city must not exceed 100 characters.",
          ),
      }),
    provinceCode: z.string().min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng chọn tỉnh / thành phố.",
          "Please select a province/city.",
        ),
    }),
    wardCode: z.string().min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng chọn phường / xã.",
          "Please select a ward/commune.",
        ),
    }),
    addressDetail: z
      .string()
      .trim()
      .min(5, {
        error: () =>
          pickLocaleText(
            "Địa chỉ chi tiết cần ít nhất 5 ký tự.",
            "Detailed address must be at least 5 characters.",
          ),
      })
      .max(200, {
        error: () =>
          pickLocaleText(
            "Địa chỉ chi tiết không được quá 200 ký tự.",
            "Detailed address must not exceed 200 characters.",
          ),
      }),
    recipientName: z
      .string()
      .trim()
      .min(1, {
        error: () =>
          pickLocaleText(
            "Vui lòng nhập tên người nhận.",
            "Please enter the recipient's name.",
          ),
      })
      .max(100, {
        error: () =>
          pickLocaleText(
            "Tên người nhận không được quá 100 ký tự.",
            "Recipient name must not exceed 100 characters.",
          ),
      }),
    recipientPhone: z
      .string()
      .trim()
      .regex(/^(?:0|\+84)\d{9}$/, {
        error: () =>
          pickLocaleText(
            "Số điện thoại phải bắt đầu bằng 0 hoặc +84 và có 9 chữ số phía sau.",
            "Phone number must start with 0 or +84 followed by 9 digits.",
          ),
      }),
  })
  .superRefine((value, ctx) => {
    const province = VIETNAM_PROVINCES.find(
      (item) => item.code === value.provinceCode && item.name === value.province,
    );
    if (!province) {
      ctx.addIssue({
        code: "custom",
        path: ["provinceCode"],
        message: pickLocaleText(
          "Vui lòng chọn tỉnh / thành phố hợp lệ.",
          "Please select a valid province/city.",
        ),
      });
    } else if (!province.wards.some((ward) => ward.code === value.wardCode)) {
      ctx.addIssue({
        code: "custom",
        path: ["wardCode"],
        message: pickLocaleText(
          "Vui lòng chọn phường / xã thuộc tỉnh / thành phố.",
          "Please select a ward/commune belonging to the province/city.",
        ),
      });
    }
  });
