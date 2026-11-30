import { z } from "zod";
import { pickLocaleText } from "../../i18n/pure.ts";

export const buyNowCheckoutSchema = z
  .object({
    deliveryMethod: z.enum(["Delivery", "Pickup"]).default("Delivery"),
    returnMethod: z.enum(["Return", "Pickup"]).optional(),
    addressId: z.string().optional(),
    recipientName: z
      .string()
      .trim()
      .max(100, {
        error: () =>
          pickLocaleText(
            "Tên người nhận tối đa 100 ký tự.",
            "Recipient name must be at most 100 characters.",
          ),
      })
      .default(""),
    recipientPhone: z.string().trim().default(""),
    deliveryNote: z
      .string()
      .trim()
      .max(500, {
        error: () =>
          pickLocaleText(
            "Ghi chú tối đa 500 ký tự.",
            "Note must be at most 500 characters.",
          ),
      })
      .default(""),
    bankAccountId: z.string().min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng chọn tài khoản nhận hoàn tiền.",
          "Please select a refund bank account.",
        ),
    }),
    termsAccepted: z.boolean().refine(Boolean, {
      error: () =>
        pickLocaleText(
          "Vui lòng đồng ý điều khoản thuê.",
          "Please agree to the rental terms.",
        ),
    }),
    saveContactToAccount: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.deliveryMethod === "Delivery" && (!data.addressId || !data.addressId.trim())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: pickLocaleText(
          "Vui lòng chọn địa chỉ nhận thiết bị.",
          "Please select a delivery address.",
        ),
        path: ["addressId"],
      });
    }
    if (data.deliveryMethod === "Pickup") {
      if (!data.recipientName || !data.recipientName.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: pickLocaleText(
            "Vui lòng nhập họ và tên người đến nhận máy.",
            "Please enter the pickup recipient's full name.",
          ),
          path: ["recipientName"],
        });
      }
      if (!data.recipientPhone || !data.recipientPhone.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: pickLocaleText(
            "Vui lòng nhập số điện thoại người đến nhận máy.",
            "Please enter the pickup recipient's phone number.",
          ),
          path: ["recipientPhone"],
        });
      } else if (!/^(?:0|\+84)\d{9}$/.test(data.recipientPhone.trim())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: pickLocaleText(
            "Số điện thoại không đúng định dạng (VD: 0912345678).",
            "Invalid phone number format (e.g., 0912345678).",
          ),
          path: ["recipientPhone"],
        });
      }
    }
  });

export type BuyNowCheckoutInput = z.input<typeof buyNowCheckoutSchema>;
export type BuyNowCheckoutValues = z.output<typeof buyNowCheckoutSchema>;
