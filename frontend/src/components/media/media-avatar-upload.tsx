"use client";

import { Camera, LoaderCircle, Plus, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import { AvatarWithSkeleton } from "@/components/ui/avatar-with-skeleton";
import { uploadMediaFile, uploadMediaFiles } from "@/services/media-service";
import type { MediaUploadResponse } from "@/types/media";
import { cn } from "@/utils/cn";

type MediaUploadMode = "single" | "multiple";

type MediaAvatarUploadProps = {
  accept?: string;
  className?: string;
  disabled?: boolean;
  emptyLabel?: string;
  fallbackText?: string;
  fieldName?: string;
  limitErrorMessage?: string | ((limit: number) => string);
  maxFiles?: number;
  maxSizeBytes?: number;
  mode?: MediaUploadMode;
  onAvatarButtonClick?: () => void;
  avatarButtonLabel?: string;
  onChange?: (
    mediaId: string | string[],
    upload: MediaUploadResponse | MediaUploadResponse[],
  ) => void;
  onUploadingChange?: (isUploading: boolean) => void;
  previewAlt?: string;
  previewUrl?: string | string[] | null;
  replaceLabel?: string;
  size?: "md" | "lg" | "xl";
  uploadLabel?: string;
  uploadFile?: (file: File) => Promise<MediaUploadResponse>;
  uploadFiles?: (files: File[]) => Promise<MediaUploadResponse[]>;
  variant?: "avatar" | "logo" | "add";
};

const sizeClassName = {
  lg: "size-24",
  md: "size-20",
  xl: "size-28",
} as const;

const fallbackTextClassName = {
  lg: "text-2xl",
  md: "text-xl",
  xl: "text-3xl",
} as const;

export function MediaAvatarUpload({
  accept = "image/*",
  className,
  disabled = false,
  emptyLabel,
  fallbackText = "DP",
  fieldName,
  limitErrorMessage,
  maxFiles = 10,
  maxSizeBytes = 20 * 1024 * 1024,
  mode = "single",
  onAvatarButtonClick,
  avatarButtonLabel,
  onChange,
  onUploadingChange,
  previewAlt,
  previewUrl,
  replaceLabel,
  size = "lg",
  uploadLabel,
  uploadFile,
  uploadFiles,
  variant = "avatar",
}: MediaAvatarUploadProps) {
  const t = useTranslations("common.media");
  const resolvedAvatarButtonLabel = avatarButtonLabel ?? t("updateImage");
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [localPreviewUrls, setLocalPreviewUrls] = useState<string[]>([]);
  const isMultiple = mode === "multiple";
  const logoEmptyLabel = emptyLabel ?? t("uploadLogo");
  const logoPreviewAlt = previewAlt ?? t("companyLogoAlt");
  const logoUploadLabel = uploadLabel ?? t("uploadCompanyLogo");
  const logoReplaceLabel = replaceLabel ?? t("replaceCompanyLogo");
  const addUploadLabel = uploadLabel ?? t("addImage");
  const previewUrls = normalizeArray(previewUrl);
  const visiblePreviewUrls =
    previewUrl !== undefined
      ? previewUrls
      : localPreviewUrls.length
        ? localPreviewUrls
        : previewUrls;

  async function handleFileChange(files: FileList | null) {
    const selectedFiles = Array.from(files ?? []);

    if (!selectedFiles.length) {
      return;
    }
    const limit = isMultiple ? maxFiles : 1;
    if (selectedFiles.length > limit) {
      const defaultLimitMessage =
        limit <= 0
          ? t("maxImagesReached")
          : isMultiple && maxFiles < 10
            ? t("remainingImageSlots", { limit })
            : t("maxImagesLimit", { limit });
      const msg = limitErrorMessage
        ? typeof limitErrorMessage === "function"
          ? limitErrorMessage(limit)
          : limitErrorMessage
        : defaultLimitMessage;
      toast.error(msg);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      return;
    }
    const oversized = selectedFiles.find((file) => file.size > maxSizeBytes);
    if (oversized) {
      const maxMB = Math.round(maxSizeBytes / (1024 * 1024));
      toast.error(
        t("imageOversized", { name: oversized.name, maxMB }),
      );
      return;
    }


    setIsUploading(true);
    onUploadingChange?.(true);

    try {
      const uploads = isMultiple
        ? uploadFiles
          ? await uploadFiles(selectedFiles)
          : await uploadMediaFiles(selectedFiles, { fieldName })
        : uploadFile
          ? await uploadFile(selectedFiles[0])
          : await uploadMediaFile(selectedFiles[0], { fieldName });
      const uploadList = Array.isArray(uploads) ? uploads : [uploads];

      setLocalPreviewUrls(uploadList.map((upload) => upload.previewUrl));

      if (Array.isArray(uploads)) {
        onChange?.(
          uploads.map((upload) => upload.mediaId),
          uploads,
        );
      } else {
        onChange?.(uploads.mediaId, uploads);
      }

      toast.success(t("uploadImageSuccess"));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("uploadImageError"),
      );
    } finally {
      setIsUploading(false);
      onUploadingChange?.(false);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-3", className)}>
      <input
        accept={accept}
        aria-label={
          variant === "add"
            ? t("selectImageFile")
            : variant === "logo"
              ? logoUploadLabel
              : t("selectAvatar")
        }
        className="sr-only"
        disabled={disabled || isUploading || Boolean(onAvatarButtonClick)}
        id={inputId}
        multiple={isMultiple}
        onChange={(event) => {
          void handleFileChange(event.target.files);
        }}
        ref={fileInputRef}
        type="file"
      />

      {variant === "logo" || variant === "add" ? (
        <button
          aria-label={
            variant === "add"
              ? addUploadLabel
              : visiblePreviewUrls[0]
                ? logoReplaceLabel
                : logoUploadLabel
          }
          className={cn(
            "relative flex shrink-0 cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-lg border border-dashed border-primary/40 bg-hover-accent text-xs font-semibold text-primary transition-colors hover:border-primary hover:bg-hover-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60",
            sizeClassName[size],
          )}
          disabled={disabled || isUploading}
          onClick={() => fileInputRef.current?.click()}
          title={variant === "add" ? addUploadLabel : undefined}
          type="button"
        >
          {variant === "add" ? (
            <Plus className="size-6" />
          ) : visiblePreviewUrls[0] ? (
            <AvatarWithSkeleton
              alt={logoPreviewAlt}
              className="size-full rounded-none bg-transparent"
              fallback="Logo"
              fallbackClassName="rounded-none bg-hover-accent text-primary"
              imageClassName="object-contain p-2"
              src={visiblePreviewUrls[0]}
            />
          ) : (
            <>
              <Upload className="size-5" />
              <span>{logoEmptyLabel}</span>
            </>
          )}
          {isUploading ? (
            <span className="absolute inset-0 grid place-items-center bg-background/80">
              <LoaderCircle className="size-5 animate-spin" />
            </span>
          ) : null}
        </button>
      ) : isMultiple && visiblePreviewUrls.length ? (
        visiblePreviewUrls.map((url, index) => (
          <AvatarPreview
            fallbackText={`${index + 1}`}
            isUploading={false}
            key={`${url}-${index}`}
            previewUrl={url}
            size={size}
          />
        ))
      ) : (
        <AvatarPreview
          fallbackText={fallbackText}
          isUploading={isUploading}
          previewUrl={visiblePreviewUrls[0]}
          size={size}
        />
      )}

      {variant === "avatar" ? (
        <button
          aria-label={resolvedAvatarButtonLabel}
          className={cn(
            "relative z-20 -ml-10 mt-auto inline-flex size-9 cursor-pointer items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground shadow-sm transition-colors hover:bg-hover-accent",
            "disabled:cursor-not-allowed disabled:opacity-70",
          )}
          disabled={disabled || isUploading}
          onClick={() => {
            if (onAvatarButtonClick) onAvatarButtonClick();
            else fileInputRef.current?.click();
          }}
          type="button"
        >
          {isUploading ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <Camera size={16} />
          )}
        </button>
      ) : null}
    </div>
  );
}

function AvatarPreview({
  fallbackText,
  isUploading,
  previewUrl,
  size,
}: {
  fallbackText: string;
  isUploading: boolean;
  previewUrl?: string;
  size: "md" | "lg" | "xl";
}) {
  return (
    <div className="relative">
      <AvatarWithSkeleton
        alt={fallbackText}
        className={cn(
          sizeClassName[size],
          "bg-secondary text-secondary-foreground",
        )}
        fallback={fallbackText}
        fallbackClassName={cn(
          "bg-secondary font-bold text-secondary-foreground",
          fallbackTextClassName[size],
        )}
        src={previewUrl}
      />
      {isUploading ? (
        <div className="absolute inset-0 grid place-items-center rounded-full bg-background/70">
          <LoaderCircle className="size-5 animate-spin text-primary" />
        </div>
      ) : null}
    </div>
  );
}

function normalizeArray(value?: string | string[] | null) {
  if (!value) {
    return [];
  }

  return Array.isArray(value) ? value.filter(Boolean) : [value].filter(Boolean);
}
