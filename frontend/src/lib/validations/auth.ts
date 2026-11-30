import { z } from "zod";
import { FULL_NAME_MAX_LENGTH } from "@/config/profile";
import { pickLocaleText } from "../../i18n/pure.ts";

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, {
      error: () => pickLocaleText("Vui lòng nhập email.", "Please enter your email."),
    })
    .email({
      error: () => pickLocaleText("Email không hợp lệ.", "Invalid email address."),
    }),
  password: z.string().min(8, {
    error: () =>
      pickLocaleText(
        "Mật khẩu phải có ít nhất 8 ký tự.",
        "Password must be at least 8 characters.",
      ),
  }),
  rememberMe: z.boolean(),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    acceptTerms: z.boolean().refine((value) => value, {
      error: () =>
        pickLocaleText(
          "Vui lòng đồng ý với điều khoản sử dụng.",
          "Please agree to the terms of service.",
        ),
    }),
    accountType: z.enum(["customer", "supplier"]),
    confirmPassword: z.string().min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng xác nhận mật khẩu.",
          "Please confirm your password.",
        ),
    }),
    email: z
      .string()
      .trim()
      .min(1, {
        error: () => pickLocaleText("Vui lòng nhập email.", "Please enter your email."),
      })
      .email({
        error: () => pickLocaleText("Email không hợp lệ.", "Invalid email address."),
      }),
    name: z
      .string()
      .trim()
      .min(1, {
        error: () =>
          pickLocaleText(
            "Vui lòng nhập họ và tên hoặc tên doanh nghiệp.",
            "Please enter your full name or business name.",
          ),
      })
      .max(FULL_NAME_MAX_LENGTH, {
        error: () =>
          pickLocaleText(
            `Họ và tên hoặc tên doanh nghiệp không được quá ${FULL_NAME_MAX_LENGTH} ký tự.`,
            `Full name or business name must not exceed ${FULL_NAME_MAX_LENGTH} characters.`,
          ),
      }),
    password: z.string().min(8, {
      error: () =>
        pickLocaleText(
          "Mật khẩu phải có ít nhất 8 ký tự.",
          "Password must be at least 8 characters.",
        ),
    }),
  })
  .refine((values) => values.password === values.confirmPassword, {
    error: () =>
      pickLocaleText(
        "Mật khẩu xác nhận không khớp.",
        "Confirmation password does not match.",
      ),
    path: ["confirmPassword"],
  });

export type RegisterFormValues = z.infer<typeof registerSchema>;

export const requestPasswordResetSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng nhập email hoặc số điện thoại.",
          "Please enter your email or phone number.",
        ),
    }),
});

export type RequestPasswordResetFormValues = z.infer<
  typeof requestPasswordResetSchema
>;

export const resetPasswordSchema = z
  .object({
    confirmPassword: z.string().min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng xác nhận mật khẩu mới.",
          "Please confirm your new password.",
        ),
    }),
    password: z.string().min(8, {
      error: () =>
        pickLocaleText(
          "Mật khẩu phải có ít nhất 8 ký tự.",
          "Password must be at least 8 characters.",
        ),
    }),
  })
  .refine((values) => values.password === values.confirmPassword, {
    error: () =>
      pickLocaleText(
        "Mật khẩu xác nhận không khớp.",
        "Confirmation password does not match.",
      ),
    path: ["confirmPassword"],
  });

export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = z
  .object({
    confirmPassword: z.string().min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng xác nhận mật khẩu mới.",
          "Please confirm your new password.",
        ),
    }),
    currentPassword: z.string().min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng nhập mật khẩu hiện tại.",
          "Please enter your current password.",
        ),
    }),
    newPassword: z.string().min(8, {
      error: () =>
        pickLocaleText(
          "Mật khẩu mới phải có ít nhất 8 ký tự.",
          "New password must be at least 8 characters.",
        ),
    }),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    error: () =>
      pickLocaleText(
        "Mật khẩu xác nhận không khớp.",
        "Confirmation password does not match.",
      ),
    path: ["confirmPassword"],
  })
  .refine((values) => values.currentPassword !== values.newPassword, {
    error: () =>
      pickLocaleText(
        "Mật khẩu mới phải khác mật khẩu hiện tại.",
        "New password must be different from your current password.",
      ),
    path: ["newPassword"],
  });

export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;
