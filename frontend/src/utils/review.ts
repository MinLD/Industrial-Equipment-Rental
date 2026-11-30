import type {
  ReviewItem,
  ReviewListPage,
  ReviewMediaItem,
} from "@/types/review";
import type { AppLocale } from "../i18n/locales.ts";
import { pickLocaleText } from "../i18n/pure.ts";

export function getReviewId(review: ReviewItem): string {
  return review.reviewId || review.id || "";
}

// ReviewService expects a quoted integer version, not an arbitrary HTTP ETag.
// Return null when there is no usable version so callers can reload the review.
export function parseReviewEtag(etag?: unknown, version?: unknown): string | null {
  for (const value of [etag, version]) {
    if (typeof value !== "string" && typeof value !== "number") continue;
    if (typeof value === "number" && (!Number.isSafeInteger(value) || value < 0)) continue;
    const match = String(value).trim().match(/^(?:(?:W\/)?"(\d+)"|(\d+))$/i);
    if (match) {
      const digits = (match[1] ?? match[2]).replace(/^0+(?=\d)/, "");
      return `"${digits}"`;
    }
  }
  return null;
}

export function formatReviewEtag(
  etag?: string | number | null,
  version?: number | string | null,
): string {
  return parseReviewEtag(etag, version) ?? '"1"';
}

export function incrementReviewEtag(etag?: string | null): string {
  const currentVersion = BigInt(formatReviewEtag(etag).slice(1, -1));
  return `"${currentVersion + BigInt(1)}"`;
}

export function normalizeReviewItem(item: ReviewItem): ReviewItem {
  const id = item.id || item.reviewId || "";
  const etag =
    item.etag !== undefined || item.version !== undefined
      ? formatReviewEtag(item.etag, item.version)
      : undefined;
  return {
    ...item,
    id,
    reviewId: item.reviewId || id,
    ...(item.authorName || item.authorMaskedName
      ? { authorName: item.authorName || item.authorMaskedName }
      : {}),
    ...(etag ? { etag } : {}),
  };
}

export function normalizeReviewListPage(
  data: ReviewListPage | null | undefined,
  page: number,
  pageSize: number,
): ReviewListPage {
  if (!data || !Array.isArray(data.items)) {
    return {
      items: [],
      page,
      pageSize,
      totalCount: 0,
      totalPages: 0,
    };
  }
  return {
    ...data,
    page: data.page ?? page,
    pageSize: data.pageSize ?? pageSize,
    totalCount: data.totalCount ?? data.items.length,
    totalPages: data.totalPages ?? (data.items.length > 0 ? 1 : 0),
    items: data.items.map(normalizeReviewItem),
  };
}

export function getReviewAuthorName(
  review: ReviewItem,
  locale?: AppLocale | string | null,
): string {
  const name =
    review.authorMaskedName ||
    review.authorName ||
    review.userName ||
    review.renterName ||
    pickLocaleText("Khách hàng ẩn danh", "Anonymous customer", locale);
  return name.trim();
}

export function getReviewAuthorAvatar(review: ReviewItem): string | null {
  return review.authorAvatarUrl || review.avatarUrl || null;
}

export function getReviewComment(review: ReviewItem): string {
  return review.comment || review.content || "";
}

export function getReviewDate(review: ReviewItem): string {
  const dateStr =
    review.createdAtUtc ||
    review.createdAt ||
    review.updatedAtUtc ||
    review.updatedAt;
  if (!dateStr) return "";
  return formatRelativeTime(dateStr);
}

export function getReviewInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return "KH";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const first = parts[0]?.[0] || "";
    const last = parts[parts.length - 1]?.[0] || "";
    return `${first}${last}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function formatRelativeTime(
  dateInput: string | Date,
  locale?: AppLocale | string | null,
): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);
  const diffWeek = Math.floor(diffDay / 7);
  const diffMonth = Math.floor(diffDay / 30);
  const diffYear = Math.floor(diffDay / 365);

  if (diffSec < 60) return pickLocaleText("Vừa xong", "Just now", locale);
  if (diffMin < 60) {
    return pickLocaleText(`${diffMin} phút trước`, `${diffMin} min ago`, locale);
  }
  if (diffHour < 24) {
    return pickLocaleText(`${diffHour} giờ trước`, `${diffHour}h ago`, locale);
  }
  if (diffDay < 7) {
    return pickLocaleText(`${diffDay} ngày trước`, `${diffDay}d ago`, locale);
  }
  if (diffWeek < 5) {
    return pickLocaleText(
      `${diffWeek} tuần trước`,
      `${diffWeek} ${diffWeek === 1 ? "week" : "weeks"} ago`,
      locale,
    );
  }
  if (diffMonth < 12) {
    return pickLocaleText(
      `${diffMonth} tháng trước`,
      `${diffMonth} ${diffMonth === 1 ? "month" : "months"} ago`,
      locale,
    );
  }
  return pickLocaleText(
    `${diffYear} năm trước`,
    `${diffYear} ${diffYear === 1 ? "year" : "years"} ago`,
    locale,
  );
}

export function getReviewMediaList(
  review: ReviewItem,
): Array<{ mediaId: string; previewUrl: string }> {
  const list: Array<{ mediaId: string; previewUrl: string }> = [];
  const rawList: Array<ReviewMediaItem | string> = [
    ...(Array.isArray(review.media) ? review.media : []),
    ...(Array.isArray(review.attachments) ? review.attachments : []),
    ...(Array.isArray(review.mediaUrls) ? review.mediaUrls : []),
  ];
  for (const item of rawList) {
    let mediaId = "";
    let previewUrl = "";
    if (typeof item === "string") {
      const value = item.trim();
      const contentId = value.match(
        /\/api\/v1\/media\/([^/?#]+)\/content(?:\/?[?#]|\/?$)/,
      )?.[1];
      if (contentId) {
        mediaId = contentId;
      } else if (/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)) {
        mediaId = value;
      } else {
        previewUrl = getReviewMediaPreviewUrl(value);
      }
    } else if (item && typeof item === "object") {
      mediaId = item.mediaId || "";
      previewUrl =
        getReviewMediaPreviewUrl(item.previewUrl) || getReviewMediaPreviewUrl(item.url);
    }
    if (
      (mediaId || previewUrl) &&
      !list.some((entry) =>
        mediaId ? entry.mediaId === mediaId : entry.previewUrl === previewUrl,
      )
    ) {
      list.push({ mediaId, previewUrl });
    }
  }

  return list;
}

// Generic content URLs are usable only when returned by ReviewService's access
// endpoint. Keep signed URLs intact instead of adding product image variants.
export function getReviewMediaPreviewUrl(
  value?: string | null,
  fromReviewAccess = false,
): string {
  if (!value || /[\\\u0000-\u001f\u007f]/.test(value)) return "";
  const url = value.trim();
  try {
    const parsed = new URL(url, "https://review.invalid");
    if (
      (!url.startsWith("/") && !/^https?:\/\//i.test(url)) ||
      url.startsWith("//") ||
      parsed.username ||
      parsed.password ||
      (!fromReviewAccess && /\/api\/v1\/media\/[^/]+\/content\/?$/.test(parsed.pathname))
    ) return "";
    return url;
  } catch {
    return "";
  }
}

export function calculateStarPercentage(count: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.round((count / total) * 100);
}
