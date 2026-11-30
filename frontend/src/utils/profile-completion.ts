import type { AuthUser } from "@/types/auth";
import type { AppLocale } from "../i18n/locales.ts";
import { pickLocaleText } from "../i18n/pure.ts";

export type ProfileCompletion = {
  isComplete: boolean;
  missingFields: string[];
};

export function getProfileCompletion(
  user: Pick<
    AuthUser,
    "maskedCitizenId" | "phoneNumber" | "dateOfBirth" | "isProfileCompleted"
  >,
  locale?: AppLocale | string | null,
): ProfileCompletion {
  const missingFields: string[] = [];

  if (!user.maskedCitizenId?.trim()) {
    missingFields.push(pickLocaleText("CCCD/CMND", "Citizen ID", locale));
  }
  if (!user.phoneNumber?.trim()) {
    missingFields.push(pickLocaleText("Số điện thoại", "Phone number", locale));
  }
  if (!user.dateOfBirth?.trim()) {
    missingFields.push(pickLocaleText("Ngày sinh", "Date of birth", locale));
  }
  if (!user.isProfileCompleted && missingFields.length === 0) {
    missingFields.push(
      pickLocaleText("Thông tin hồ sơ cá nhân", "Personal profile information", locale),
    );
  }

  return {
    isComplete: user.isProfileCompleted && missingFields.length === 0,
    missingFields,
  };
}
