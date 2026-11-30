import { z } from "zod";

import { pickLocaleText } from "../../i18n/pure.ts";
import { findProvince, isProvinceWardPair } from "@/lib/locations/vietnam-divisions";

const guidRegex =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const emptyGuid = "00000000-0000-0000-0000-000000000000";

export const organizationLogoMediaIdSchema = z
  .string()
  .regex(guidRegex, {
    error: () =>
      pickLocaleText("Mã ảnh logo không hợp lệ.", "Invalid logo image ID."),
  })
  .refine((value) => value !== emptyGuid, {
    error: () =>
      pickLocaleText("Mã ảnh logo không hợp lệ.", "Invalid logo image ID."),
  });

export const businessInformationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng nhập tên doanh nghiệp.",
          "Please enter the business name.",
        ),
    })
    .max(150, {
      error: () =>
        pickLocaleText(
          "Tên doanh nghiệp không được quá 150 ký tự.",
          "Business name must not exceed 150 characters.",
        ),
    }),
  type: z.literal(1, {
    error: () =>
      pickLocaleText(
        "Loại tổ chức phải là nhà cung cấp.",
        "Organization type must be Supplier.",
      ),
  }),
  taxCode: z
    .string()
    .trim()
    .regex(/^\d{10}(-\d{3})?$/, {
      error: () =>
        pickLocaleText(
          "Mã số thuế phải gồm 10 số hoặc 10 số-3 số.",
          "Tax code must be 10 digits or 10 digits followed by a hyphen and 3 digits.",
        ),
    }),
  establishedDate: z.union([
    z.literal(""),
    z.iso.date({
      error: () =>
        pickLocaleText(
          "Ngày thành lập phải là ngày hợp lệ theo định dạng YYYY-MM-DD.",
          "Established date must be a valid date in YYYY-MM-DD format.",
        ),
    }),
  ]),
  website: z
    .string()
    .trim()
    .max(500, {
      error: () =>
        pickLocaleText(
          "Website không được quá 500 ký tự.",
          "Website must not exceed 500 characters.",
        ),
    })
    .refine(
      (value) => {
        if (!value) {
          return true;
        }

        if (!/^(https?|ftp):\/\//i.test(value)) {
          return false;
        }

        try {
          const url = new URL(value);

          return Boolean(url.hostname);
        } catch {
          return false;
        }
      },
      {
        error: () =>
          pickLocaleText(
            "Website phải là URL đầy đủ, bắt đầu bằng http://, https:// hoặc ftp://.",
            "Website must be a full URL starting with http://, https://, or ftp://.",
          ),
      },
    ),
  logoMediaId: organizationLogoMediaIdSchema.or(z.literal("")),
  description: z
    .string()
    .max(2000, {
      error: () =>
        pickLocaleText(
          "Giới thiệu doanh nghiệp không được quá 2.000 ký tự.",
          "Business description must not exceed 2,000 characters.",
        ),
    }),
});

export const businessLicenseMediaIdSchema = z
  .string()
  .min(1, {
    error: () =>
      pickLocaleText(
        "Vui lòng tải giấy phép kinh doanh.",
        "Please upload the business license.",
      ),
  })
  .regex(guidRegex, {
    error: () =>
      pickLocaleText(
        "Mã tài liệu giấy phép kinh doanh không hợp lệ.",
        "Invalid business license document ID.",
      ),
  })
  .refine((value) => value !== emptyGuid, {
    error: () =>
      pickLocaleText(
        "Mã tài liệu giấy phép kinh doanh không hợp lệ.",
        "Invalid business license document ID.",
      ),
  });

export const legalInformationSchema = z.object({
  businessLicenseNumber: z
    .string()
    .trim()
    .max(50, {
      error: () =>
        pickLocaleText(
          "Số giấy phép kinh doanh không được quá 50 ký tự.",
          "Business license number must not exceed 50 characters.",
        ),
    }),
  businessLicenseIssuedDate: z.union([
    z.literal(""),
    z.iso.date({
      error: () =>
        pickLocaleText(
          "Ngày cấp phải là ngày hợp lệ theo định dạng YYYY-MM-DD.",
          "Issue date must be a valid date in YYYY-MM-DD format.",
        ),
    }),
  ]),
  businessLicenseIssuedPlace: z
    .string()
    .trim()
    .max(200, {
      error: () =>
        pickLocaleText(
          "Nơi cấp giấy phép không được quá 200 ký tự.",
          "License issuing authority must not exceed 200 characters.",
        ),
    }),
  legalRepresentativeName: z
    .string()
    .trim()
    .min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng nhập họ và tên người đại diện.",
          "Please enter the legal representative's full name.",
        ),
    })
    .max(100, {
      error: () =>
        pickLocaleText(
          "Họ và tên người đại diện không được quá 100 ký tự.",
          "Legal representative's full name must not exceed 100 characters.",
        ),
    }),
  legalRepresentativeCitizenId: z
    .string()
    .trim()
    .refine((value) => !value || /^\d{12}$/.test(value), {
      error: () =>
        pickLocaleText(
          "CCCD/CMND người đại diện phải gồm đúng 12 chữ số.",
          "Legal representative's citizen ID must be exactly 12 digits.",
        ),
    }),
  businessLicenseDocumentMediaId: businessLicenseMediaIdSchema,
});

const contactInformationFieldsSchema = z.object({
  contactEmail: z
    .string()
    .trim()
    .min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng nhập email liên hệ.",
          "Please enter a contact email.",
        ),
    })
    .email({
      error: () =>
        pickLocaleText("Email liên hệ không hợp lệ.", "Invalid contact email."),
    })
    .max(254, {
      error: () =>
        pickLocaleText(
          "Email liên hệ không được quá 254 ký tự.",
          "Contact email must not exceed 254 characters.",
        ),
    }),
  contactPhone: z
    .string()
    .trim()
    .regex(/^(0|\+84)\d{9}$/, {
      error: () =>
        pickLocaleText(
          "Số điện thoại phải gồm 0 và 9 số hoặc +84 và 9 số.",
          "Phone number must start with 0 or +84 followed by 9 digits.",
        ),
    }),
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
    })
    .refine((value) => !value || Boolean(findProvince(value)), {
      error: () =>
        pickLocaleText("Tỉnh / thành phố không hợp lệ.", "Invalid province/city."),
    }),
  ward: z
    .string()
    .trim()
    .min(1, {
      error: () =>
        pickLocaleText("Vui lòng chọn phường / xã.", "Please select a ward/commune."),
    })
    .max(100, {
      error: () =>
        pickLocaleText(
          "Phường / xã không được quá 100 ký tự.",
          "Ward/commune must not exceed 100 characters.",
        ),
    }),
  address: z
    .string()
    .trim()
    .min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng nhập địa chỉ chi tiết.",
          "Please enter a detailed address.",
        ),
    })
    .max(250, {
      error: () =>
        pickLocaleText(
          "Địa chỉ chi tiết không được quá 250 ký tự.",
          "Detailed address must not exceed 250 characters.",
        ),
    }),
});

// Apply the same relationship check to the step and the full form schemas.
function validateProvinceWard(
  value: { province: string; ward: string },
  context: z.RefinementCtx,
) {
  if (value.province && value.ward && !isProvinceWardPair(value.province, value.ward)) {
    context.addIssue({
      code: "custom",
      path: ["ward"],
      message: pickLocaleText(
        "Phường / xã không thuộc tỉnh / thành phố đã chọn.",
        "Ward/commune does not belong to the selected province/city.",
      ),
    });
  }
}

export const contactInformationSchema = contactInformationFieldsSchema.superRefine(validateProvinceWard);

export const partnerRegistrationSchema = businessInformationSchema
  .extend(legalInformationSchema.shape)
  .extend(contactInformationFieldsSchema.shape)
  .superRefine(validateProvinceWard);

export type PartnerRegistrationFormValues = z.infer<
  typeof partnerRegistrationSchema
>;

export const BUSINESS_INFORMATION_FIELDS = [
  "name",
  "type",
  "taxCode",
  "establishedDate",
  "website",
  "logoMediaId",
  "description",
] as const satisfies readonly (keyof PartnerRegistrationFormValues)[];

export const LEGAL_INFORMATION_FIELDS = [
  "businessLicenseNumber",
  "businessLicenseIssuedDate",
  "businessLicenseIssuedPlace",
  "legalRepresentativeName",
  "legalRepresentativeCitizenId",
  "businessLicenseDocumentMediaId",
] as const satisfies readonly (keyof PartnerRegistrationFormValues)[];

export const CONTACT_INFORMATION_FIELDS = [
  "contactEmail",
  "contactPhone",
  "province",
  "ward",
  "address",
] as const satisfies readonly (keyof PartnerRegistrationFormValues)[];
