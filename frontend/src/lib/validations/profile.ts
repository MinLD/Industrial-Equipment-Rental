import { z } from "zod";
import { FULL_NAME_MAX_LENGTH } from "@/config/profile";
import { pickLocaleText } from "../../i18n/pure.ts";

const optionalText = z.string().trim().optional();
const vietnamPhoneRegex = /^(0\d{9}|\+84\d{9})$/;

export const profileSchema = z.object({
  dateOfBirth: optionalText.refine(
    (value) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value),
    {
      error: () => pickLocaleText("Ngày sinh không hợp lệ.", "Invalid date of birth."),
    },
  ),
  email: z
    .string()
    .trim()
    .min(1, {
      error: () => pickLocaleText("Vui lòng nhập email.", "Please enter your email."),
    })
    .email({
      error: () => pickLocaleText("Email không hợp lệ.", "Invalid email address."),
    }),
  fullName: z
    .string()
    .trim()
    .min(1, {
      error: () =>
        pickLocaleText("Vui lòng nhập họ và tên.", "Please enter your full name."),
    })
    .max(FULL_NAME_MAX_LENGTH, {
      error: () =>
        pickLocaleText(
          `Họ và tên không được quá ${FULL_NAME_MAX_LENGTH} ký tự.`,
          `Full name must not exceed ${FULL_NAME_MAX_LENGTH} characters.`,
        ),
    }),
  identityNumber: optionalText.refine(
    (value) => !value || /^\d{12}$/.test(value),
    {
      error: () =>
        pickLocaleText(
          "CCCD/CMND phải gồm 12 chữ số.",
          "Citizen ID must be 12 digits.",
        ),
    },
  ),
  phoneNumber: optionalText.refine(
    (value) => !value || vietnamPhoneRegex.test(value.replace(/\s/g, "")),
    {
      error: () =>
        pickLocaleText("Số điện thoại không hợp lệ.", "Invalid phone number."),
    },
  ),
});

export type ProfileFormValues = z.infer<typeof profileSchema>;
