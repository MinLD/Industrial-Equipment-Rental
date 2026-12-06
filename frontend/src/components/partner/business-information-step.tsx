"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { Controller, useFormContext, useWatch } from "react-hook-form";

import { TextareaField } from "@/components/forms/textarea-field";
import { TextField } from "@/components/forms/text-field";
import { MediaAvatarUpload } from "@/components/media/media-avatar-upload";
import { Button } from "@/components/ui/button";
import {
  organizationLogoMediaIdSchema,
  type PartnerRegistrationFormValues,
} from "@/lib/validations/partner-registration";
import { uploadMediaFile } from "@/services/media-service";
import { cn } from "@/utils/cn";

const LOGO_CONTENT_TYPES = ["image/jpeg", "image/png", "image/webp"];

type BusinessInformationStepProps = {
  compact?: boolean;
  isUploadingLogo: boolean;
  logoPreviewUrl: string;
  onLogoPreviewChange: (url: string) => void;
  onLogoUploadingChange: (isUploading: boolean) => void;
};

export function BusinessInformationStep({
  compact = false,
  isUploadingLogo,
  logoPreviewUrl,
  onLogoPreviewChange,
  onLogoUploadingChange,
}: BusinessInformationStepProps) {
  const t = useTranslations("account");
  const {
    control,
    formState: { errors },
    register,
  } = useFormContext<PartnerRegistrationFormValues>();
  const description = useWatch({ control, name: "description" });

  const uploadOrganizationLogo = useCallback(
    async (file: File) => {
      if (!LOGO_CONTENT_TYPES.includes(file.type)) {
        throw new Error(t("partner.businessStep.errors.invalidLogoFormat"));
      }

      const upload = await uploadMediaFile(file);

      if (!organizationLogoMediaIdSchema.safeParse(upload.mediaId).success) {
        throw new Error(t("partner.businessStep.errors.invalidLogoMediaId"));
      }

      if (upload.status.toLowerCase() !== "ready") {
        throw new Error(t("partner.businessStep.errors.logoNotReady"));
      }

      return upload;
    },
    [t],
  );

  return (
    <div className={cn("mt-6 grid gap-5", compact && "mt-0 gap-4")}>
      <Controller
        control={control}
        name="logoMediaId"
        render={({ field, fieldState }) => (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase text-foreground">
              {t("partner.businessStep.logoHeading")}
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <MediaAvatarUpload
                accept={LOGO_CONTENT_TYPES.join(",")}
                onChange={(mediaId, upload) => {
                  if (typeof mediaId === "string" && !Array.isArray(upload)) {
                    field.onChange(mediaId);
                    onLogoPreviewChange(upload.previewUrl);
                  }
                }}
                onUploadingChange={onLogoUploadingChange}
                previewUrl={logoPreviewUrl}
                uploadFile={uploadOrganizationLogo}
                variant="logo"
              />
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  {t("partner.businessStep.logoHint")}
                </p>
                {field.value ? (
                  <Button
                    disabled={isUploadingLogo}
                    onClick={() => {
                      field.onChange("");
                      onLogoPreviewChange("");
                    }}
                    size="sm"
                    type="button"
                    variant="ghost"
                  >
                    {t("partner.businessStep.removeLogo")}
                  </Button>
                ) : null}
              </div>
            </div>
            <input name={field.name} type="hidden" value={field.value} />
            {fieldState.error ? (
              <p className="text-xs font-medium text-error">
                {fieldState.error.message}
              </p>
            ) : null}
          </div>
        )}
      />

      <TextField
        autoComplete="organization"
        error={errors.name?.message}
        id="partner-name"
        label={t("partner.businessStep.nameLabel")}
        maxLength={150}
        placeholder={t("partner.businessStep.namePlaceholder")}
        required
        {...register("name")}
      />

      <div className={cn("grid gap-5 sm:grid-cols-2", compact && "gap-4")}>
        <TextField
          error={errors.taxCode?.message}
          id="partner-tax-code"
          label={t("partner.businessStep.taxCodeLabel")}
          maxLength={14}
          placeholder={t("partner.businessStep.taxCodePlaceholder")}
          required
          {...register("taxCode")}
        />
        <TextField
          error={errors.establishedDate?.message}
          id="partner-established-date"
          label={t("partner.businessStep.establishedDateLabel")}
          type="date"
          {...register("establishedDate")}
        />
      </div>

      <TextField
        autoComplete="url"
        error={errors.website?.message}
        id="partner-website"
        label={t("partner.businessStep.websiteLabel")}
        maxLength={500}
        placeholder="https://example.com"
        type="url"
        {...register("website")}
      />

      <TextareaField
        characterCount={description?.length ?? 0}
        error={errors.description?.message}
        id="partner-description"
        label={t("partner.businessStep.descriptionLabel")}
        maxLength={2000}
        placeholder={t("partner.businessStep.descriptionPlaceholder")}
        {...register("description")}
      />
    </div>
  );
}
