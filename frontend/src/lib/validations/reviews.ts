import { z } from "zod";
import { pickLocaleText } from "../../i18n/pure.ts";

/**
 * Đếm số lượng Unicode scalar values (code points) theo đúng chuẩn Unicode.
 * Không dùng chuỗi string.length đơn thuần (vốn đếm UTF-16 code units).
 */
export function countUnicodeScalars(value: string | null | undefined): number {
  if (!value) return 0;
  return Array.from(value).length;
}

export const REVIEW_MAX_COMMENT_SCALARS = 1000;

export const REVIEW_STATES = [
  "AVAILABLE",
  "REVIEWED",
  "EXPIRED",
  "NOT_ELIGIBLE",
  "UNKNOWN",
] as const;

export type ReviewState = (typeof REVIEW_STATES)[number];

export const EMPTY_UUID = "00000000-0000-0000-0000-000000000000";
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(val: unknown): val is string {
  if (typeof val !== "string") return false;
  const trimmed = val.trim();
  if (trimmed === EMPTY_UUID) return false;
  return UUID_REGEX.test(trimmed);
}

export function isValidIsoTimestampWithTimezone(val: unknown): val is string {
  if (typeof val !== "string") return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  // Bắt buộc có timezone offset: 'Z' hoặc [+-]HH:MM, [+-]HHMM, [+-]HH
  const tzRegex = /(?:Z|[+-]\d{2}(?::?\d{2})?)$/i;
  if (!tzRegex.test(trimmed)) return false;
  const timestamp = Date.parse(trimmed);
  return !Number.isNaN(timestamp);
}

export type ReviewStatus = {
  state: ReviewState;
  reviewId: string | null;
  deadlineAt: string | null;
};

/**
 * Chuẩn hóa trạng thái review từ dữ liệu thô (cả server-side và client fetch).
 * Quy tắc:
 * - Input thiếu, null, không phải object hoặc state không nhận diện: trả { state: "UNKNOWN", reviewId: null, deadlineAt: null }.
 * - reviewId khác null phải là UUID hợp lệ và khác UUID rỗng.
 * - deadlineAt khác null phải là timestamp ISO có timezone và parse được.
 * - REVIEWED bắt buộc có reviewId hợp lệ; thiếu/sai ID chuyển cả trạng thái thành UNKNOWN.
 * - AVAILABLE và EXPIRED phải có deadline hợp lệ; metadata thiếu hoặc sai chuyển thành UNKNOWN.
 * - Review đã tồn tại vẫn cho phép deadline null theo contract backend.
 * - Trạng thái không đọc được phải xóa metadata đi kèm, tránh vô tình dùng ID lỗi.
 */
export function normalizeReviewStatus(raw: unknown): ReviewStatus {
  if (!raw || typeof raw !== "object") {
    return { state: "UNKNOWN", reviewId: null, deadlineAt: null };
  }

  const obj = raw as Record<string, unknown>;
  if (typeof obj.state !== "string") {
    return { state: "UNKNOWN", reviewId: null, deadlineAt: null };
  }

  const rawState = obj.state.trim().toUpperCase();

  const rawReviewId =
    typeof obj.reviewId === "string" && obj.reviewId.trim().length > 0
      ? obj.reviewId.trim()
      : null;
  const validReviewId =
    rawReviewId && isValidUuid(rawReviewId) ? rawReviewId.toLowerCase() : null;

  const rawDeadline =
    typeof obj.deadlineAt === "string" && obj.deadlineAt.trim().length > 0
      ? obj.deadlineAt.trim()
      : null;
  const validDeadline =
    rawDeadline && isValidIsoTimestampWithTimezone(rawDeadline) ? rawDeadline : null;

  switch (rawState) {
    case "REVIEWED": {
      // REVIEWED bắt buộc có reviewId hợp lệ; thiếu hoặc sai ID chuyển cả trạng thái thành UNKNOWN
      if (!validReviewId) {
        return { state: "UNKNOWN", reviewId: null, deadlineAt: null };
      }
      return {
        state: "REVIEWED",
        reviewId: validReviewId,
        deadlineAt: validDeadline,
      };
    }
    case "AVAILABLE": {
      // AVAILABLE phải có deadline hợp lệ; metadata thiếu hoặc sai chuyển thành UNKNOWN
      if (!validDeadline) {
        return { state: "UNKNOWN", reviewId: null, deadlineAt: null };
      }
      return {
        state: "AVAILABLE",
        reviewId: null,
        deadlineAt: validDeadline,
      };
    }
    case "EXPIRED": {
      // EXPIRED phải có deadline hợp lệ; metadata thiếu hoặc sai chuyển thành UNKNOWN
      if (!validDeadline) {
        return { state: "UNKNOWN", reviewId: null, deadlineAt: null };
      }
      return {
        state: "EXPIRED",
        reviewId: null,
        deadlineAt: validDeadline,
      };
    }
    case "NOT_ELIGIBLE": {
      return {
        state: "NOT_ELIGIBLE",
        reviewId: null,
        deadlineAt: null,
      };
    }
    default: {
      return {
        state: "UNKNOWN",
        reviewId: null,
        deadlineAt: null,
      };
    }
  }
}

export function resolveRentalItemReviewStatus(
  raw: unknown,
  itemStatus?: string | null,
): ReviewStatus {
  const reviewStatus = normalizeReviewStatus(raw);
  if (reviewStatus.state === "REVIEWED") return reviewStatus;

  // Existing reviews remain readable, but a known unfinished rental item must
  // not offer creation or show review-status warnings, including stale status.
  switch (typeof itemStatus === "string" ? itemStatus.trim().toUpperCase() : null) {
    case "PENDING_PAYMENT":
    case "PAID":
    case "PENDING_SUPPLIER_CONFIRMATION":
    case "AWAITING_HANDOVER":
    case "IN_RENTAL":
    case "PENDING_SETTLEMENT":
    case "REJECTED":
    case "EXPIRED":
    case "CANCELLED":
      return { state: "NOT_ELIGIBLE", reviewId: null, deadlineAt: null };
    default:
      return reviewStatus;
  }
}

/**
 * Zod schema chuẩn hóa reviewStatus.
 * Biến đổi mọi input không hợp lệ thành UNKNOWN mà không làm throw/fail toàn bộ DTO chứa nó.
 */
export const reviewStatusSchema = z
  .unknown()
  .transform(normalizeReviewStatus);

export const createReviewSchema = z.object({
  orderId: z.string().refine(isValidUuid, {
    error: () => pickLocaleText("Mã đơn hàng không hợp lệ.", "Invalid order ID."),
  }),
  itemId: z.string().refine(isValidUuid, {
    error: () =>
      pickLocaleText("Mã thiết bị thuê không hợp lệ.", "Invalid rental item ID."),
  }),
  rating: z
    .number()
    .int({
      error: () =>
        pickLocaleText(
          "Điểm đánh giá phải là số nguyên.",
          "Rating must be an integer.",
        ),
    })
    .min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng chọn tối thiểu 1 sao.",
          "Please select at least 1 star.",
        ),
    })
    .max(5, {
      error: () =>
        pickLocaleText("Đánh giá tối đa 5 sao.", "Maximum rating is 5 stars."),
    }),
  comment: z
    .string()
    .refine(
      (val: string) => countUnicodeScalars(val.trim()) <= REVIEW_MAX_COMMENT_SCALARS,
      {
        error: () =>
          pickLocaleText(
            `Bình luận tối đa ${REVIEW_MAX_COMMENT_SCALARS} ký tự.`,
            `Comment must be at most ${REVIEW_MAX_COMMENT_SCALARS} characters.`,
          ),
      },
    )
    .transform((val) => val.trim() || undefined)
    .optional()
    .nullable(),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;

export const reviewDetailSchema = z.object({
  reviewId: z.string().refine(isValidUuid, {
    error: () => pickLocaleText("Mã review không hợp lệ.", "Invalid review ID."),
  }),
  orderId: z.string().refine(isValidUuid, {
    error: () => pickLocaleText("Mã đơn hàng không hợp lệ.", "Invalid order ID."),
  }),
  itemId: z.string().refine(isValidUuid, {
    error: () => pickLocaleText("Mã thiết bị không hợp lệ.", "Invalid item ID."),
  }),
  direction: z.string(),
  authorId: z.string().refine(isValidUuid, {
    error: () => pickLocaleText("Mã tác giả không hợp lệ.", "Invalid author ID."),
  }),
  subjectId: z.string().refine(isValidUuid, {
    error: () => pickLocaleText("Mã đối tượng không hợp lệ.", "Invalid subject ID."),
  }),
  equipmentListingId: z.string().refine(isValidUuid).optional().nullable(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().nullable().optional(),
  authorState: z.string(),
  moderationState: z.string(),
  version: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string().nullable().optional(),
  withdrawnAt: z.string().nullable().optional(),
  canEditUntil: z.string().nullable().optional(),
});

export type ReviewDetail = z.infer<typeof reviewDetailSchema>;

export const reviewMediaItemSchema = z.object({
  id: z.string().refine(isValidUuid).optional(),
  reviewId: z.string().refine(isValidUuid).optional(),
  mediaId: z.string().refine(isValidUuid, {
    error: () => pickLocaleText("Mã media không hợp lệ.", "Invalid media ID."),
  }),
  mediaType: z.string(),
  createdAt: z.string().optional(),
  version: z.number().int().optional(),
});

export type ReviewMediaItem = z.infer<typeof reviewMediaItemSchema>;

export const mediaAccessSchema = z.object({
  mediaId: z.string().refine(isValidUuid, {
    error: () => pickLocaleText("Mã media không hợp lệ.", "Invalid media ID."),
  }),
  url: z
    .string()
    .url({
      error: () =>
        pickLocaleText("URL truy cập media không hợp lệ.", "Invalid media access URL."),
    })
    .refine((u) => /^https?:\/\//i.test(u), {
      error: () =>
        pickLocaleText(
          "URL media phải là đường dẫn HTTP hoặc HTTPS tuyệt đối.",
          "Media URL must be an absolute HTTP or HTTPS URL.",
        ),
    }),
  expiresAtUtc: z.string().refine(
    (val) => {
      const t = Date.parse(val);
      return !Number.isNaN(t);
    },
    {
      error: () =>
        pickLocaleText("Thời gian hết hạn không hợp lệ.", "Invalid expiration time."),
    },
  ),
});

export type MediaAccess = z.infer<typeof mediaAccessSchema>;
