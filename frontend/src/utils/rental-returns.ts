import type { AppLocale } from "../i18n/locales.ts";
import { pickLocaleText } from "../i18n/pure.ts";

export function normalizeEnumKey(value?: string | null): string {
  return value ? value.toUpperCase().replace(/[\s_-]/g, "") : "";
}

export function formatReturnRequestStatus(
  status?: string | null,
  locale?: AppLocale | string | null,
): {
  label: string;
  variant: "warning" | "destructive" | "success" | "default" | "muted";
} {
  const key = normalizeEnumKey(status);
  switch (key) {
    case "PENDINGSUPPLIERCONFIRMATION":
      return {
        label: pickLocaleText("Chờ xác nhận", "Pending confirmation", locale),
        variant: "warning",
      };
    case "DISPUTED":
      return {
        label: pickLocaleText("Có bất đồng", "Disputed", locale),
        variant: "destructive",
      };
    case "CONFIRMED":
      return {
        label: pickLocaleText("Đã xác nhận", "Confirmed", locale),
        variant: "success",
      };
    case "REJECTED":
      return {
        label: pickLocaleText("Đã từ chối", "Rejected", locale),
        variant: "destructive",
      };
    case "RESOLVED":
      return {
        label: pickLocaleText("Đã phân xử", "Resolved", locale),
        variant: "default",
      };
    default:
      return { label: status || "—", variant: "muted" };
  }
}

export function formatRentalItemStatus(
  status?: string | null,
  locale?: AppLocale | string | null,
): string {
  const key = normalizeEnumKey(status);
  const map: Record<string, [string, string]> = {
    PENDINGPAYMENT: ["Chờ thanh toán", "Pending payment"],
    PAID: ["Đã thanh toán", "Paid"],
    PENDINGSUPPLIERCONFIRMATION: ["Chờ xác nhận", "Pending confirmation"],
    AWAITINGHANDOVER: ["Chờ bàn giao", "Awaiting handover"],
    INRENTAL: ["Đang thuê", "In rental"],
    PENDINGSETTLEMENT: ["Chờ quyết toán", "Pending settlement"],
    COMPLETED: ["Hoàn tất", "Completed"],
    REJECTED: ["Đã từ chối", "Rejected"],
    EXPIRED: ["Hết hạn", "Expired"],
    CANCELLED: ["Đã hủy", "Cancelled"],
    CANCELED: ["Đã hủy", "Cancelled"],
  };
  const entry = map[key];
  return entry ? pickLocaleText(entry[0], entry[1], locale) : status || "—";
}

export function formatUnitCondition(
  condition?: string | null,
  locale?: AppLocale | string | null,
): string {
  const key = normalizeEnumKey(condition);
  if (key === "NORMAL") return pickLocaleText("Bình thường", "Normal", locale);
  if (key === "DAMAGED") return pickLocaleText("Hư hại", "Damaged", locale);
  return condition || "—";
}

export function formatAssignmentStatus(
  status?: string | null,
  locale?: AppLocale | string | null,
): {
  label: string;
  isDamaged: boolean;
} {
  const key = normalizeEnumKey(status);
  switch (key) {
    case "RETURNEDNORMAL":
      return {
        label: pickLocaleText("Đã trả bình thường", "Returned (Normal)", locale),
        isDamaged: false,
      };
    case "RETURNEDDAMAGED":
      return {
        label: pickLocaleText("Đã trả (Hư hại)", "Returned (Damaged)", locale),
        isDamaged: true,
      };
    case "HANDEDOVER":
      return {
        label: pickLocaleText("Đã bàn giao", "Handed over", locale),
        isDamaged: false,
      };
    case "ASSIGNED":
      return {
        label: pickLocaleText("Đã gán máy", "Assigned", locale),
        isDamaged: false,
      };
    case "RELEASED":
      return {
        label: pickLocaleText("Đã hoàn kho", "Released", locale),
        isDamaged: false,
      };
    default:
      return { label: status || "—", isDamaged: false };
  }
}

export function formatActorRole(
  role?: string | null,
  locale?: AppLocale | string | null,
): string {
  const key = normalizeEnumKey(role);
  if (key === "RENTER") return pickLocaleText("Khách thuê", "Renter", locale);
  if (key === "SUPPLIER") return pickLocaleText("Nhà cung cấp", "Supplier", locale);
  if (key === "ADMIN") return pickLocaleText("Quản trị viên", "Administrator", locale);
  if (key === "SYSTEM") return pickLocaleText("Hệ thống", "System", locale);
  return role || pickLocaleText("Hệ thống", "System", locale);
}

export function formatReturnDecision(
  decision?: string | null,
  locale?: AppLocale | string | null,
): string {
  const key = normalizeEnumKey(decision);
  if (key === "CONFIRMRECEIVED") {
    return pickLocaleText(
      "Xác nhận thực nhận thiết bị",
      "Confirm equipment receipt",
      locale,
    );
  }
  if (key === "REJECTREQUEST") {
    return pickLocaleText(
      "Bác yêu cầu trả máy",
      "Reject return request",
      locale,
    );
  }
  return decision || "—";
}

export function isUnitProcessingStatus(status?: string | null): boolean {
  const key = normalizeEnumKey(status);
  return key === "PENDINGSUPPLIERCONFIRMATION" || key === "DISPUTED";
}

export type ActiveReturnUnitCandidate = {
  returnRequestId: string;
  submittedAt?: string | null;
  rentalUnitAssignmentId: string;
  mediaIds: string[];
  status: string;
};

export function findActiveReturnUnitForAssignment(
  returnRequests:
    | Array<{
        returnRequestId: string;
        submittedAt?: string | null;
        units?: Array<{
          rentalUnitAssignmentId?: string;
          assignmentId?: string;
          mediaIds?: string[];
          status?: string;
        }>;
      }>
    | undefined,
  assignmentId: string,
): ActiveReturnUnitCandidate | null {
  if (!returnRequests || returnRequests.length === 0) return null;

  const candidates: ActiveReturnUnitCandidate[] = [];

  for (const r of returnRequests) {
    for (const u of r.units ?? []) {
      const uAssignmentId = u.rentalUnitAssignmentId || u.assignmentId;
      if (uAssignmentId === assignmentId && isUnitProcessingStatus(u.status)) {
        candidates.push({
          returnRequestId: r.returnRequestId,
          submittedAt: r.submittedAt,
          rentalUnitAssignmentId: uAssignmentId,
          mediaIds: u.mediaIds ?? [],
          status: u.status || "",
        });
      }
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const timeA = a.submittedAt ? new Date(a.submittedAt).getTime() : 0;
    const timeB = b.submittedAt ? new Date(b.submittedAt).getTime() : 0;
    const validTimeA = Number.isNaN(timeA) ? 0 : timeA;
    const validTimeB = Number.isNaN(timeB) ? 0 : timeB;

    if (validTimeB !== validTimeA) {
      return validTimeB - validTimeA;
    }
    return (b.returnRequestId || "").localeCompare(a.returnRequestId || "");
  });

  const newestActiveUnit = candidates[0];
  if (!newestActiveUnit.mediaIds || newestActiveUnit.mediaIds.length === 0) {
    return null;
  }

  return newestActiveUnit;
}
