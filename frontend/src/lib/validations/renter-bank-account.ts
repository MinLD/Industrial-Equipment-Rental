import { z } from "zod";
import { pickLocaleText } from "../../i18n/pure.ts";

export const renterBankAccountSchema = z.object({
  bankCode: z
    .string()
    .trim()
    .min(1, {
      error: () =>
        pickLocaleText("Vui lòng nhập mã ngân hàng.", "Please enter the bank code."),
    })
    .max(50, {
      error: () =>
        pickLocaleText(
          "Mã ngân hàng tối đa 50 ký tự.",
          "Bank code must be at most 50 characters.",
        ),
    })
    .transform((val) => val.toUpperCase()),
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{6,20}$/, {
      error: () =>
        pickLocaleText(
          "Số tài khoản phải gồm 6–20 chữ số.",
          "Account number must be 6–20 digits.",
        ),
    }),
  accountHolderName: z
    .string()
    .trim()
    .min(2, {
      error: () =>
        pickLocaleText(
          "Tên chủ tài khoản cần ít nhất 2 ký tự.",
          "Account holder name must be at least 2 characters.",
        ),
    })
    .max(100, {
      error: () =>
        pickLocaleText(
          "Tên chủ tài khoản tối đa 100 ký tự.",
          "Account holder name must be at most 100 characters.",
        ),
    })
    .transform((val) => val.toUpperCase()),
});

export type RenterBankAccountFormData = z.infer<typeof renterBankAccountSchema>;
