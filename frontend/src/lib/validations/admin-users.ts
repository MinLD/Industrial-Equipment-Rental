import { z } from "zod";
import { pickLocaleText } from "../../i18n/pure.ts";

export const ADMIN_USER_ROLE_OPTIONS = [
  "Admin",
  "Customer",
  "Supplier",
] as const;

const createAdminUserDetailsSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, {
      error: () => pickLocaleText("Vui lòng nhập email.", "Please enter an email address."),
    })
    .email({
      error: () => pickLocaleText("Email không hợp lệ.", "Invalid email address."),
    }),
  fullName: z.string().trim().min(1, {
    error: () => pickLocaleText("Vui lòng nhập họ tên.", "Please enter full name."),
  }),
  password: z.string().min(1, {
    error: () => pickLocaleText("Vui lòng nhập mật khẩu.", "Please enter a password."),
  }),
});

const adminUserRoleIdSchema = z.uuid({
  error: () =>
    pickLocaleText("Vui lòng chọn vai trò hợp lệ.", "Please select a valid role."),
});

export const createAdminUserSchema = createAdminUserDetailsSchema.extend({
  roleId: adminUserRoleIdSchema,
});

export const createAdminUserRequestSchema = createAdminUserDetailsSchema.extend({
  roleIds: z.array(adminUserRoleIdSchema).min(1, {
    error: () =>
      pickLocaleText(
        "Vui lòng chọn ít nhất một vai trò.",
        "Please select at least one role.",
      ),
  }),
});

export const updateAdminUserSchema = z.object({
  avatarMediaId: z.string().trim().optional(),
  citizenId: z
    .string()
    .trim()
    .optional()
    .refine((value) => !value || /^\d{12}$/.test(value), {
      error: () =>
        pickLocaleText(
          "CCCD/CMND phải gồm 12 chữ số.",
          "Citizen ID must be 12 digits.",
        ),
    }),
  dateOfBirth: z.string().trim().optional(),
  email: z
    .string()
    .trim()
    .email({
      error: () => pickLocaleText("Email không hợp lệ.", "Invalid email address."),
    })
    .optional()
    .or(z.literal("")),
  fullName: z.string().trim().min(1, {
    error: () => pickLocaleText("Vui lòng nhập họ tên.", "Please enter full name."),
  }),
  isActive: z.enum(["active", "locked"], {
    error: () => pickLocaleText("Trạng thái không hợp lệ.", "Invalid status."),
  }),
  phoneNumber: z
    .string()
    .trim()
    .optional()
    .refine((value) => !value || /^(0|\+84)\d{9}$/.test(value), {
      error: () =>
        pickLocaleText("Số điện thoại không hợp lệ.", "Invalid phone number."),
    }),
});

export type CreateAdminUserFormValues = z.infer<typeof createAdminUserSchema>;
export type UpdateAdminUserFormValues = z.infer<typeof updateAdminUserSchema>;
