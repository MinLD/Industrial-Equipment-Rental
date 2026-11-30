import type { AppLocale } from "../i18n/locales.ts";
import { pickLocaleText } from "../i18n/pure.ts";

/**
 * Helpers for rental deductions and settlement deadline handling
 */

export function getDeductionTimeRemaining(
  deadline?: string | null,
  locale?: AppLocale | string | null,
): {
  isOverdue: boolean;
  displayText: string;
  remainingHours: number;
  remainingMinutes: number;
} {
  if (!deadline) {
    return { isOverdue: false, displayText: "", remainingHours: 0, remainingMinutes: 0 };
  }

  const deadlineMs = new Date(deadline).getTime();
  if (Number.isNaN(deadlineMs)) {
    return { isOverdue: false, displayText: "", remainingHours: 0, remainingMinutes: 0 };
  }

  const diffMs = deadlineMs - Date.now();
  if (diffMs <= 0) {
    return {
      isOverdue: true,
      displayText: pickLocaleText("Đã quá hạn 48 giờ", "48-hour deadline passed", locale),
      remainingHours: 0,
      remainingMinutes: 0,
    };
  }

  const totalMinutes = Math.floor(diffMs / (60 * 1000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  let displayText = "";
  if (days > 0) {
    displayText = pickLocaleText(
      `Còn ${days} ngày ${hours} giờ`,
      `${days}d ${hours}h left`,
      locale,
    );
  } else if (hours > 0) {
    displayText = pickLocaleText(
      `Còn ${hours} giờ ${minutes} phút`,
      `${hours}h ${minutes}m left`,
      locale,
    );
  } else {
    displayText = pickLocaleText(
      `Còn ${minutes} phút`,
      `${minutes}m left`,
      locale,
    );
  }

  return {
    isOverdue: false,
    displayText,
    remainingHours: days * 24 + hours,
    remainingMinutes: minutes,
  };
}

export function formatDamageLevelBadge(
  level: number,
  locale?: AppLocale | string | null,
): {
  label: string;
  variant: "default" | "muted" | "success" | "warning" | "destructive";
} {
  switch (level) {
    case 0:
      return {
        label: pickLocaleText(
          "Mức 0: Không hư (0%)",
          "Level 0: No damage (0%)",
          locale,
        ),
        variant: "success",
      };
    case 1:
      return {
        label: pickLocaleText(
          "Mức 1: Nhẹ (10%)",
          "Level 1: Minor (10%)",
          locale,
        ),
        variant: "warning",
      };
    case 2:
      return {
        label: pickLocaleText(
          "Mức 2: Vừa (30%)",
          "Level 2: Moderate (30%)",
          locale,
        ),
        variant: "warning",
      };
    case 3:
      return {
        label: pickLocaleText(
          "Mức 3: Nặng (50%)",
          "Level 3: Severe (50%)",
          locale,
        ),
        variant: "destructive",
      };
    case 4:
      return {
        label: pickLocaleText(
          "Mức 4: Hỏng hoàn toàn (100%)",
          "Level 4: Total loss (100%)",
          locale,
        ),
        variant: "destructive",
      };
    default:
      return {
        label: pickLocaleText(`Mức ${level}`, `Level ${level}`, locale),
        variant: "default",
      };
  }
}
