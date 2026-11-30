"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { MediaUploadError, uploadMediaFile } from "@/services/media-service";
import { ApiError } from "@/services/api-error";
import {
  attachReviewMedia,
  detachReviewMedia,
  getReviewDetail,
  getReviewMedia,
} from "@/services/review-attachment-service";
import { compressImageFile } from "@/utils/image-compression";

export const MAX_REVIEW_ATTACHMENTS = 5;
export const MAX_REVIEW_VIDEOS = 1;
export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
export const MAX_VIDEO_SIZE_BYTES = 20 * 1024 * 1024;

export type AttachmentStatus =
  | "pending"
  | "uploading"
  | "attaching"
  | "attached"
  | "error"
  | "reconciling";

export type AttachmentErrorStep = "upload" | "attach" | "reconcile";

export type ReviewAttachmentItem = {
  localId: string;
  file: File;
  preparePromise?: Promise<File>;
  preparedFile?: File;
  previewUrl: string;
  isVideo: boolean;
  uploadIdempotencyKey: string;
  mediaId: string | null;
  status: AttachmentStatus;
  error?: string;
  failedStep?: AttachmentErrorStep;
};

export type UseReviewAttachmentsOptions = {
  sessionId?: string;
  onEtagUpdate?: (newEtag: string) => void;
};

function isUploadNotRetryable(error: unknown) {
  return (error instanceof MediaUploadError || error instanceof ApiError) &&
    error.code?.replace(/[^a-z]/gi, "").toLowerCase() === "uploadnotretryable";
}

export function useReviewAttachments(options?: UseReviewAttachmentsOptions) {
  const t = useTranslations("reviews");
  const [files, setFiles] = useState<ReviewAttachmentItem[]>([]);
  const [isMutating, setIsMutating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const filesRef = useRef<ReviewAttachmentItem[]>([]);
  const isMutatingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef(true);
  const sessionIdRef = useRef<string | undefined>(options?.sessionId);

  useEffect(() => {
    sessionIdRef.current = options?.sessionId;
  }, [options?.sessionId]);

  const updateFiles = useCallback(
    (updater: (prev: ReviewAttachmentItem[]) => ReviewAttachmentItem[]) => {
      const next = updater(filesRef.current);
      filesRef.current = next;
      if (isMountedRef.current) {
        setFiles(next);
      }
      return next;
    },
    [],
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      for (const item of filesRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const clearValidationError = useCallback(() => {
    setValidationError(null);
  }, []);

  const addFiles = useCallback(
    async (
      fileList: FileList | File[],
      existingServerInput: { mediaId: string; mediaType: string }[] | number = 0,
      existingHasVideoFlag = false,
    ) => {
      setValidationError(null);
      const incoming = Array.from(fileList);
      if (!incoming.length) return [];

      let serverCount = 0;
      let serverHasVideo = false;
      const serverMediaIds = new Set<string>();

      if (Array.isArray(existingServerInput)) {
        serverCount = existingServerInput.length;
        serverHasVideo = existingServerInput.some((m) => m.mediaType.startsWith("video/"));
        for (const m of existingServerInput) {
          serverMediaIds.add(m.mediaId);
        }
      } else {
        serverCount = existingServerInput;
        serverHasVideo = existingHasVideoFlag;
      }

      // Avoid double-counting items that already exist on server
      const currentUnattached = filesRef.current.filter(
        (f) => !f.mediaId || !serverMediaIds.has(f.mediaId),
      );

      let totalCount = serverCount + currentUnattached.length;
      let totalVideos =
        (serverHasVideo ? 1 : 0) + currentUnattached.filter((f) => f.isVideo).length;

      const newItems: ReviewAttachmentItem[] = [];

      for (const file of incoming) {
        if (totalCount >= MAX_REVIEW_ATTACHMENTS) {
          setValidationError(t("attachments.maxFilesError", { max: MAX_REVIEW_ATTACHMENTS }));
          break;
        }

        const isVideo = file.type === "video/mp4" || file.type === "video/webm";
        const isImage =
          file.type === "image/jpeg" ||
          file.type === "image/png" ||
          file.type === "image/webp";

        if (!isVideo && !isImage) {
          setValidationError(t("attachments.invalidFileError", { name: file.name }));
          continue;
        }

        if (isVideo) {
          if (totalVideos >= MAX_REVIEW_VIDEOS) {
            setValidationError(t("attachments.maxVideosError", { max: MAX_REVIEW_VIDEOS }));
            continue;
          }
          if (file.size > MAX_VIDEO_SIZE_BYTES) {
            setValidationError(t("attachments.videoSizeError", { name: file.name }));
            continue;
          }
          totalVideos++;
        } else {
          if (file.size > MAX_IMAGE_SIZE_BYTES) {
            setValidationError(t("attachments.imageSizeError", { name: file.name }));
            continue;
          }
        }

        totalCount++;

        const localId = crypto.randomUUID();
        const previewUrl = URL.createObjectURL(file);
        const uploadIdempotencyKey = crypto.randomUUID();

        let preparePromise: Promise<File>;
        let preparedFile: File | undefined;

        if (isVideo) {
          preparedFile = file;
          preparePromise = Promise.resolve(file);
        } else {
          preparePromise = compressImageFile(file)
            .then((compressed) => {
              updateFiles((prev) =>
                prev.map((f) => (f.localId === localId ? { ...f, preparedFile: compressed } : f)),
              );
              return compressed;
            })
            .catch((err) => {
              // shortcut: fallback to original image when compression fails, upgrade if quality policy requires rejecting
              console.warn("Image compression failed, using original file:", err);
              updateFiles((prev) =>
                prev.map((f) => (f.localId === localId ? { ...f, preparedFile: file } : f)),
              );
              return file;
            });
        }

        newItems.push({
          localId,
          file,
          preparePromise,
          preparedFile,
          previewUrl,
          isVideo,
          uploadIdempotencyKey,
          mediaId: null,
          status: "pending",
        });
      }

      if (newItems.length > 0) {
        updateFiles((prev) => [...prev, ...newItems]);
      }

      return newItems;
    },
    [t, updateFiles],
  );

  const removeFile = useCallback(
    (localId: string) => {
      if (isMutatingRef.current) return;
      updateFiles((prev) => {
        const target = prev.find((f) => f.localId === localId);
        if (target) {
          URL.revokeObjectURL(target.previewUrl);
        }
        return prev.filter((f) => f.localId !== localId);
      });
    },
    [updateFiles],
  );

  const reset = useCallback(() => {
    for (const item of filesRef.current) {
      URL.revokeObjectURL(item.previewUrl);
    }
    updateFiles(() => []);
    setValidationError(null);
  }, [updateFiles]);

  /**
   * Đối soát danh sách media của review khi attach hoặc detach gặp timeout/412/mạng.
   */
  const reconcileAttachment = useCallback(
    async (
      reviewId: string,
      targetMediaId: string,
      signal?: AbortSignal,
    ): Promise<{ isAttached: boolean; latestEtag: string }> => {
      const [detailRes, mediaList] = await Promise.all([
        getReviewDetail(reviewId, { signal }),
        getReviewMedia(reviewId, { signal }),
      ]);

      const isAttached = mediaList.some((m) => m.mediaId === targetMediaId);
      return { isAttached, latestEtag: detailRes.etag };
    },
    [],
  );

  /**
   * Giữ bytes và upload key khi kết quả chưa rõ. Chỉ đổi key khi server xác nhận
   * lượt tải cũ đã kết thúc và không thể tiếp tục.
   */
  const processSingleFile = useCallback(
    async (
      item: ReviewAttachmentItem,
      reviewId: string,
      workingEtag: string,
      signal?: AbortSignal,
    ): Promise<{ success: boolean; nextEtag: string }> => {
      let currentMediaId = item.mediaId;
      let nextEtag = workingEtag;

      // Ensure file preparation completes before upload starts
      let fileToUpload = item.preparedFile;
      if (!fileToUpload && item.preparePromise) {
        try {
          fileToUpload = await item.preparePromise;
        } catch {
          fileToUpload = item.file;
        }
      }
      if (!fileToUpload) {
        fileToUpload = item.file;
      }

      // Freeze prepared file once first upload starts
      updateFiles((prev) =>
        prev.map((f) => (f.localId === item.localId ? { ...f, preparedFile: fileToUpload } : f)),
      );

      // If previous step was reconcile error, reconcile first before any mutation!
      if (item.status === "error" && item.failedStep === "reconcile" && currentMediaId) {
        updateFiles((prev) =>
          prev.map((f) =>
            f.localId === item.localId
              ? { ...f, status: "reconciling", error: undefined, failedStep: undefined }
              : f,
          ),
        );

        try {
          const reconcile = await reconcileAttachment(reviewId, currentMediaId, signal);
          nextEtag = reconcile.latestEtag;
          options?.onEtagUpdate?.(nextEtag);

          if (reconcile.isAttached) {
            updateFiles((prev) =>
              prev.map((f) =>
                f.localId === item.localId
                  ? { ...f, status: "attached", error: undefined, failedStep: undefined }
                  : f,
              ),
            );
            return { success: true, nextEtag };
          }
          // Not attached: proceed to attach with fresh nextEtag
        } catch {
          updateFiles((prev) =>
            prev.map((f) =>
              f.localId === item.localId
                ? {
                    ...f,
                    status: "error",
                    error: t("attachments.reconcileError"),
                    failedStep: "reconcile",
                  }
                : f,
            ),
          );
          return { success: false, nextEtag };
        }
      }

      // Step 1: Upload (if no mediaId yet)
      if (!currentMediaId) {
        updateFiles((prev) =>
          prev.map((f) =>
            f.localId === item.localId
              ? { ...f, status: "uploading", error: undefined, failedStep: undefined }
              : f,
          ),
        );

        try {
          let uploadKey = item.uploadIdempotencyKey;
          const upload = () => uploadMediaFile(fileToUpload, {
            idempotencyKey: uploadKey,
            skipCompression: true,
            signal,
          });
          let uploadRes;
          try {
            uploadRes = await upload();
          } catch (error) {
            if (!isUploadNotRetryable(error) || signal?.aborted) throw error;
            uploadKey = crypto.randomUUID();
            updateFiles((prev) => prev.map((f) => f.localId === item.localId
              ? { ...f, uploadIdempotencyKey: uploadKey }
              : f));
            // One fresh attempt only; repeated terminal failures return to the UI.
            uploadRes = await upload();
          }

          currentMediaId = uploadRes.mediaId;
          updateFiles((prev) =>
            prev.map((f) =>
              f.localId === item.localId
                ? { ...f, mediaId: currentMediaId, status: "attaching" }
                : f,
            ),
          );
        } catch (uploadErr) {
          const terminal = isUploadNotRetryable(uploadErr);
          const errMessage = terminal
            ? t("attachments.uploadSessionEnded")
            : uploadErr instanceof Error ? uploadErr.message : t("attachments.uploadFailed");
          updateFiles((prev) =>
            prev.map((f) =>
              f.localId === item.localId
                ? {
                    ...f,
                    ...(terminal ? { uploadIdempotencyKey: crypto.randomUUID() } : {}),
                    status: "error", error: errMessage, failedStep: "upload",
                  }
                : f,
            ),
          );
          return { success: false, nextEtag };
        }
      }

      // Step 2: Attach to review with latest ETag
      updateFiles((prev) =>
        prev.map((f) =>
          f.localId === item.localId
            ? { ...f, status: "attaching", error: undefined, failedStep: undefined }
            : f,
        ),
      );

      try {
        const attachRes = await attachReviewMedia(
          reviewId,
          currentMediaId,
          nextEtag,
          fileToUpload.type,
          { signal },
        );

        nextEtag = attachRes.newEtag;
        options?.onEtagUpdate?.(nextEtag);

        updateFiles((prev) =>
          prev.map((f) =>
            f.localId === item.localId
              ? { ...f, status: "attached", error: undefined, failedStep: undefined }
              : f,
          ),
        );

        return { success: true, nextEtag };
      } catch (attachErr) {
        // Step 5 & 6: Attach network/timeout/412 error: reconcile detail and media list
        updateFiles((prev) =>
          prev.map((f) =>
            f.localId === item.localId
              ? { ...f, status: "reconciling", error: t("attachments.reconcilingStatus") }
              : f,
          ),
        );

        try {
          const reconcile = await reconcileAttachment(reviewId, currentMediaId, signal);
          nextEtag = reconcile.latestEtag;
          options?.onEtagUpdate?.(nextEtag);

          if (reconcile.isAttached) {
            updateFiles((prev) =>
              prev.map((f) =>
                f.localId === item.localId
                  ? { ...f, status: "attached", error: undefined, failedStep: undefined }
                  : f,
              ),
            );
            return { success: true, nextEtag };
          }

          const rawMsg =
            attachErr instanceof Error ? attachErr.message : t("attachments.attachFailed");
          updateFiles((prev) =>
            prev.map((f) =>
              f.localId === item.localId
                ? { ...f, status: "error", error: rawMsg, failedStep: "attach" }
                : f,
            ),
          );
          return { success: false, nextEtag };
        } catch {
          // Reconciliation error: keep unknown state, failedStep="reconcile"
          updateFiles((prev) =>
            prev.map((f) =>
              f.localId === item.localId
                ? {
                    ...f,
                    status: "error",
                    error: t("attachments.reconcileError"),
                    failedStep: "reconcile",
                  }
                : f,
            ),
          );
          return { success: false, nextEtag };
        }
      }
    },
    [options, reconcileAttachment, t, updateFiles],
  );

  /**
   * Tiếp tục hàng đợi: đối soát/retry tệp lỗi hoặc xử lý tiếp các tệp pending theo thứ tự chọn.
   */
  const resumeQueue = useCallback(
    async (
      reviewId: string,
      initialEtag: string,
      startFromLocalId?: string,
    ): Promise<{ success: boolean; finalEtag: string; allAttached: boolean }> => {
      if (isMutatingRef.current) {
        return {
          success: false,
          finalEtag: initialEtag,
          allAttached: !filesRef.current.some((f) => f.status !== "attached"),
        };
      }

      isMutatingRef.current = true;
      setIsMutating(true);
      const abortCtrl = new AbortController();
      abortControllerRef.current = abortCtrl;

      let currentEtag = initialEtag;
      let allSuccess = true;

      try {
        const currentList = filesRef.current;
        let startIndex = 0;
        if (startFromLocalId) {
          const found = currentList.findIndex((f) => f.localId === startFromLocalId);
          if (found !== -1) startIndex = found;
        }

        for (let i = startIndex; i < currentList.length; i++) {
          const item = filesRef.current[i];
          if (!item || item.status === "attached") continue;

          if (abortCtrl.signal.aborted) {
            allSuccess = false;
            break;
          }

          const res = await processSingleFile(item, reviewId, currentEtag, abortCtrl.signal);
          currentEtag = res.nextEtag;
          if (!res.success) {
            allSuccess = false;
            // Stop chain here; subsequent files remain pending
            break;
          }
        }

        const allAttached = !filesRef.current.some((f) => f.status !== "attached");
        return { success: allSuccess, finalEtag: currentEtag, allAttached };
      } finally {
        isMutatingRef.current = false;
        setIsMutating(false);
        abortControllerRef.current = null;
      }
    },
    [processSingleFile],
  );

  const uploadAndAttachAll = useCallback(
    (reviewId: string, initialEtag: string) => resumeQueue(reviewId, initialEtag),
    [resumeQueue],
  );

  const retryAndContinue = useCallback(
    (localId: string, reviewId: string, currentEtag: string) =>
      resumeQueue(reviewId, currentEtag, localId),
    [resumeQueue],
  );

  /**
   * Gỡ đính kèm media với cơ chế đối soát khi timeout/412
   */
  const detachSingle = useCallback(
    async (
      reviewId: string,
      mediaId: string,
      currentEtag: string,
    ): Promise<{ success: boolean; finalEtag: string; error?: string }> => {
      if (isMutatingRef.current) {
        return { success: false, finalEtag: currentEtag, error: t("attachments.busyError") };
      }

      isMutatingRef.current = true;
      setIsMutating(true);
      const abortCtrl = new AbortController();
      abortControllerRef.current = abortCtrl;

      try {
        const res = await detachReviewMedia(reviewId, mediaId, currentEtag, {
          signal: abortCtrl.signal,
        });
        options?.onEtagUpdate?.(res.newEtag);
        return { success: true, finalEtag: res.newEtag };
      } catch (detachErr) {
        // Đối soát danh sách media xem mediaId đã biến mất chưa
        try {
          const reconcile = await reconcileAttachment(reviewId, mediaId, abortCtrl.signal);
          options?.onEtagUpdate?.(reconcile.latestEtag);

          if (!reconcile.isAttached) {
            // Media đã không còn trong danh sách -> coi thao tác thành công
            return { success: true, finalEtag: reconcile.latestEtag };
          }

          return {
            success: false,
            finalEtag: reconcile.latestEtag,
            error: detachErr instanceof Error ? detachErr.message : t("attachments.detachFailed"),
          };
        } catch {
          return {
            success: false,
            finalEtag: currentEtag,
            error: t("attachments.detachReconcileError"),
          };
        }
      } finally {
        isMutatingRef.current = false;
        setIsMutating(false);
        abortControllerRef.current = null;
      }
    },
    [options, reconcileAttachment, t],
  );

  return {
    files,
    filesRef,
    isMutating,
    validationError,
    addFiles,
    removeFile,
    reset,
    uploadAndAttachAll,
    resumeQueue,
    retryAndContinue,
    retrySingle: retryAndContinue,
    detachSingle,
    clearValidationError,
  };
}
