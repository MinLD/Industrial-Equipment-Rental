import { API_ENDPOINTS } from "../config/api-endpoints.ts";
import { pickLocaleText } from "../i18n/pure.ts";
import { authApiClient } from "./api-client.ts";
import type { MediaUploadResponse, MediaUploadResult } from "../types/media.ts";
import { compressImageFile } from "../utils/image-compression.ts";

export const MAX_MEDIA_FILES_PER_BATCH = 10;
export const MEDIA_UPLOAD_TIMEOUT_MS = 60_000;

type UploadMediaOptions = {
  fieldName?: string;
  idempotencyKey?: string;
  skipCompression?: boolean;
  maxFiles?: number;
  signal?: AbortSignal;
};

const DEFAULT_MEDIA_FILE_FIELD_NAME = "Files";
const IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";

export class MediaUploadError extends Error {
  readonly code: string | null;
  readonly fileName: string | null;
  readonly index: number;

  constructor(result: MediaUploadResult) {
    super(
      result.error?.message ??
        result.error?.code ??
        pickLocaleText("Không thể tải tệp lên.", "Unable to upload file."),
    );
    this.name = "MediaUploadError";
    this.code = result.error?.code ?? null;
    this.fileName = result.fileName;
    this.index = result.index;
  }
}

export async function uploadMediaFile(
  file: File,
  options: UploadMediaOptions = {},
) {
  const [upload] = await uploadMediaFiles([file], options);

  if (!upload) {
    throw new Error(
      pickLocaleText(
        "Không nhận được phản hồi upload tệp.",
        "No response received for file upload.",
      ),
    );
  }

  return upload;
}

export async function uploadMediaFiles(
  files: File[],
  options: UploadMediaOptions = {},
) {
  if (!files.length) {
    return [];
  }
  const maxFiles = options.maxFiles ?? MAX_MEDIA_FILES_PER_BATCH;
  if (files.length > maxFiles) {
    throw new Error(
      pickLocaleText(
        `Chỉ được tải lên tối đa ${maxFiles} tệp trong một lần.`,
        `You can upload at most ${maxFiles} files at once.`,
      ),
    );
  }
  const processedFiles = options.skipCompression
    ? files
    : await Promise.all(
        files.map((file) =>
          file.type.startsWith("video/") ? file : compressImageFile(file),
        ),
      );

  const formData = new FormData();

  for (const file of processedFiles) {
    formData.append(options.fieldName ?? DEFAULT_MEDIA_FILE_FIELD_NAME, file);
  }

  const controller = new AbortController();
  const timer = setTimeout(
    () =>
      controller.abort(
        new Error(
          pickLocaleText(
            "Upload timed out sau 60 giây.",
            "Upload timed out after 60 seconds.",
          ),
        ),
      ),
    MEDIA_UPLOAD_TIMEOUT_MS,
  );
  if (options.signal) {
    if (options.signal.aborted) {
      clearTimeout(timer);
      controller.abort(options.signal.reason);
    } else {
      options.signal.addEventListener("abort", () => {
        clearTimeout(timer);
        controller.abort(options.signal?.reason);
      }, { once: true });
    }
  }

  try {
    const response = await authApiClient(API_ENDPOINTS.backend.media.upload, {
      body: formData,
      headers: {
        [IDEMPOTENCY_KEY_HEADER]: options.idempotencyKey ?? crypto.randomUUID(),
      },
      method: "POST",
      signal: controller.signal,
    });
    const results = (await response.json()) as MediaUploadResult[];

    return normalizeUploadResults(results);
  } finally {
    clearTimeout(timer);
  }
}

function normalizeUploadResults(results: MediaUploadResult[]) {
  return [...results]
    .sort((current, next) => current.index - next.index)
    .map((result) => {
      if (result.error) {
        throw new MediaUploadError(result);
      }

      if (!result.media) {
        throw new Error(
          pickLocaleText(
            `Không nhận được media cho tệp ${result.fileName ?? ""}.`,
            `No media returned for file ${result.fileName ?? ""}.`,
          ).trim(),
        );
      }

      return {
        contentType: result.media.contentType ?? "",
        mediaId: result.media.mediaId,
        originalFileName: result.media.originalFileName ?? result.fileName ?? "",
        previewUrl: result.media.previewUrl ?? "",
        previewUrlExpiresAtUtc: result.media.previewUrlExpiresAtUtc ?? "",
        sizeBytes: result.media.sizeBytes,
        status: result.media.status ?? "",
        imageVariants: result.media.imageVariants ?? [],
      } satisfies MediaUploadResponse;
    });
}

