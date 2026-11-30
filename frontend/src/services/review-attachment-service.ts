import { API_ENDPOINTS } from "../config/api-endpoints.ts";
import { pickLocaleText } from "../i18n/pure.ts";
import { authApiClient, authApiClientJson } from "./api-client.ts";
import { parseReviewEtag } from "../utils/review.ts";
import {
  createReviewSchema,
  mediaAccessSchema,
  reviewDetailSchema,
  reviewMediaItemSchema,
  type CreateReviewInput,
  type MediaAccess,
  type ReviewDetail,
  type ReviewMediaItem,
} from "../lib/validations/reviews.ts";

export const REVIEW_API_TIMEOUT_MS = 10_000;

export type CreateReviewResult = {
  reviewId: string;
  version: number;
  etag: string;
};

export type ReviewDetailResult = {
  review: ReviewDetail;
  etag: string;
};

export type AttachReviewMediaResult = {
  media: ReviewMediaItem;
  newEtag: string;
};

export type DetachReviewMediaResult = {
  newEtag: string;
};

export type ReviewRequestOptions = {
  signal?: AbortSignal;
};

export async function getReviewViewerId(options?: ReviewRequestOptions): Promise<string | null> {
  const data = await authApiClientJson<{ id?: string }>(API_ENDPOINTS.backend.currentUser.me, {
    cache: "no-store",
    signal: options?.signal,
  });
  return typeof data?.id === "string" ? data.id.toLowerCase() : null;
}

function extractEtag(response: Response, fallbackVersion?: number): string | null {
  return parseReviewEtag(response.headers.get("etag"), fallbackVersion);
}

function createTimeoutSignal(parentSignal?: AbortSignal, timeoutMs = REVIEW_API_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(
    () =>
      controller.abort(
        new Error(
          pickLocaleText(
            `Yêu cầu quá hạn (${timeoutMs / 1000}s).`,
            `Request timed out (${timeoutMs / 1000}s).`,
          ),
        ),
      ),
    timeoutMs,
  );
  if (parentSignal) {
    if (parentSignal.aborted) {
      clearTimeout(timer);
      controller.abort(parentSignal.reason);
    } else {
      parentSignal.addEventListener(
        "abort",
        () => {
          clearTimeout(timer);
          controller.abort(parentSignal.reason);
        },
        { once: true },
      );
    }
  }
  return {
    signal: controller.signal,
    cleanup: () => clearTimeout(timer),
  };
}

export async function createReview(
  input: CreateReviewInput,
  idempotencyKey: string,
  options?: ReviewRequestOptions,
): Promise<CreateReviewResult> {
  const payload = createReviewSchema.parse(input);
  const { signal, cleanup } = createTimeoutSignal(options?.signal);

  try {
    const response = await authApiClient(API_ENDPOINTS.backend.reviews.create, {
      method: "POST",
      headers: {
        "Idempotency-Key": idempotencyKey,
      },
      json: payload,
      signal,
    });

    const data = (await response.json()) as { reviewId: string; version: number };
    const etag = extractEtag(response, data.version) ??
      (await getReviewDetail(data.reviewId, { signal })).etag;

    return {
      reviewId: data.reviewId,
      version: Number(etag.slice(1, -1)),
      etag,
    };
  } finally {
    cleanup();
  }
}

export async function getReviewDetail(
  reviewId: string,
  options?: ReviewRequestOptions,
): Promise<ReviewDetailResult> {
  const { signal, cleanup } = createTimeoutSignal(options?.signal);

  try {
    const response = await authApiClient(
      API_ENDPOINTS.backend.reviews.detail(reviewId),
      {
        cache: "no-store",
        signal,
      },
    );

    const data = reviewDetailSchema.parse(await response.json());
    const etag = extractEtag(response, data.version);
    if (!etag) {
      throw new Error(
        pickLocaleText(
          "Không xác định được phiên bản đánh giá. Vui lòng tải lại trước khi thay đổi tệp đính kèm.",
          "Unable to determine review version. Please reload before modifying attachments.",
        ),
      );
    }

    return {
      review: data,
      etag,
    };
  } finally {
    cleanup();
  }
}

export async function getReviewMedia(
  reviewId: string,
  options?: ReviewRequestOptions,
): Promise<ReviewMediaItem[]> {
  const { signal, cleanup } = createTimeoutSignal(options?.signal);

  try {
    const response = await authApiClient(
      API_ENDPOINTS.backend.reviews.media(reviewId),
      {
        cache: "no-store",
        signal,
      },
    );

    const list = (await response.json()) as unknown[];
    return list.map((item) => reviewMediaItemSchema.parse(item));
  } finally {
    cleanup();
  }
}

export async function getMediaAccess(
  reviewId: string,
  mediaId: string,
  options?: ReviewRequestOptions,
): Promise<MediaAccess> {
  const { signal, cleanup } = createTimeoutSignal(options?.signal);

  try {
    const response = await authApiClient(
      API_ENDPOINTS.backend.reviews.mediaAccess(reviewId, mediaId),
      {
        cache: "no-store",
        signal,
      },
    );

    return mediaAccessSchema.parse(await response.json());
  } finally {
    cleanup();
  }
}

export async function attachReviewMedia(
  reviewId: string,
  mediaId: string,
  etag: string,
  mediaType?: string,
  options?: ReviewRequestOptions,
): Promise<AttachReviewMediaResult> {
  const { signal, cleanup } = createTimeoutSignal(options?.signal);

  try {
    const currentEtag = parseReviewEtag(etag) ??
      (await getReviewDetail(reviewId, { signal })).etag;
    const response = await authApiClient(
      API_ENDPOINTS.backend.reviews.media(reviewId),
      {
        method: "POST",
        headers: {
          "If-Match": currentEtag,
        },
        json: {
          mediaId,
          mediaType: mediaType || undefined,
        },
        signal,
      },
    );

    const data = reviewMediaItemSchema.parse(await response.json());
    const newEtag = extractEtag(response, data.version) ??
      (await getReviewDetail(reviewId, { signal })).etag;

    return {
      media: data,
      newEtag,
    };
  } finally {
    cleanup();
  }
}

export async function detachReviewMedia(
  reviewId: string,
  mediaId: string,
  etag: string,
  options?: ReviewRequestOptions,
): Promise<DetachReviewMediaResult> {
  const { signal, cleanup } = createTimeoutSignal(options?.signal);

  try {
    const currentEtag = parseReviewEtag(etag) ??
      (await getReviewDetail(reviewId, { signal })).etag;
    const response = await authApiClient(
      API_ENDPOINTS.backend.reviews.detachMedia(reviewId, mediaId),
      {
        method: "DELETE",
        headers: {
          "If-Match": currentEtag,
        },
        signal,
      },
    );

    const newEtag = extractEtag(response) ??
      (await getReviewDetail(reviewId, { signal })).etag;

    return {
      newEtag,
    };
  } finally {
    cleanup();
  }
}
