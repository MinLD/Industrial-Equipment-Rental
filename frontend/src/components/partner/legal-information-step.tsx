"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { Controller, useFormContext } from "react-hook-form";

import { TextField } from "@/components/forms/text-field";
import { MediaDocumentUpload } from "@/components/media/media-document-upload";
import {
  businessLicenseMediaIdSchema,
  type PartnerRegistrationFormValues,
} from "@/lib/validations/partner-registration";
import { uploadMediaFile } from "@/services/media-service";
import type { MediaDocumentReference } from "@/types/media";
import { cn } from "@/utils/cn";

type LegalInformationStepProps = {
  compact?: boolean;
  licenseDocument: MediaDocumentReference | null;
  onLicenseDocumentChange: (upload: MediaDocumentReference | null) => void;
  onLicenseUploadingChange: (isUploading: boolean) => void;
};

export function LegalInformationStep({
  compact = false,
  licenseDocument,
  onLicenseDocumentChange,
  onLicenseUploadingChange,
}: LegalInformationStepProps) {
  const t = useTranslations("account");
  const {
    control,
    formState: { errors },
    register,
  } = useFormContext<PartnerRegistrationFormValues>();

  const uploadBusinessLicense = useCallback(
    async (file: File) => {
      const upload = await uploadMediaFile(file);

      if (!businessLicenseMediaIdSchema.safeParse(upload.mediaId).success) {
        throw new Error(t("partner.legalStep.errors.invalidLicenseMediaId"));
      }

      if (upload.status.toLowerCase() !== "ready") {
        throw new Error(t("partner.legalStep.errors.documentNotReady"));
      }

      return upload;
    },
    [t],
  );

  return (
    <div className={cn("mt-8 space-y-8", compact && "mt-0 space-y-5")}>
      <section aria-labelledby="partner-license-heading" className={compact ? "space-y-3" : "space-y-4"}>
        <h2
          className="text-xs font-bold uppercase text-foreground"
          id="partner-license-heading"
        >
          {t("partner.legalStep.licenseHeading")}
        </h2>
        <TextField
          error={errors.businessLicenseNumber?.message}
          id="partner-license-number"
          label={t("partner.legalStep.licenseNumberLabel")}
          maxLength={50}
          placeholder={t("partner.legalStep.licenseNumberPlaceholder")}
          {...register("businessLicenseNumber")}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            error={errors.businessLicenseIssuedDate?.message}
            id="partner-license-date"
            label={t("partner.legalStep.issuedDateLabel")}
            type="date"
            {...register("businessLicenseIssuedDate")}
          />
          <TextField
            error={errors.businessLicenseIssuedPlace?.message}
            id="partner-license-place"
            label={t("partner.legalStep.issuedPlaceLabel")}
            maxLength={200}
            placeholder={t("partner.legalStep.issuedPlacePlaceholder")}
            {...register("businessLicenseIssuedPlace")}
          />
        </div>
      </section>

      <section
        aria-labelledby="partner-representative-heading"
        className={compact ? "space-y-3" : "space-y-4"}
      >
        <h2
          className="text-xs font-bold uppercase text-foreground"
          id="partner-representative-heading"
        >
          {t("partner.legalStep.representativeHeading")}
        </h2>
        <TextField
          autoComplete="name"
          error={errors.legalRepresentativeName?.message}
          id="partner-representative-name"
          label={t("partner.legalStep.representativeNameLabel")}
          maxLength={100}
          placeholder={t("partner.legalStep.representativeNamePlaceholder")}
          required
          {...register("legalRepresentativeName")}
        />
        <div>
          <TextField
            aria-describedby={
              errors.legalRepresentativeCitizenId
                ? "partner-representative-citizen-id-error partner-representative-citizen-id-hint"
                : "partner-representative-citizen-id-hint"
            }
            error={errors.legalRepresentativeCitizenId?.message}
            id="partner-representative-citizen-id"
            inputMode="numeric"
            label={t("partner.legalStep.citizenIdLabel")}
            maxLength={12}
            placeholder={t("partner.legalStep.citizenIdPlaceholder")}
            required
            {...register("legalRepresentativeCitizenId")}
          />
          <p
            className="mt-1.5 text-xs text-muted-foreground"
            id="partner-representative-citizen-id-hint"
          ></p>
        </div>
      </section>

      <section aria-labelledby="partner-document-heading" className="space-y-3">
        <h2
          className="text-xs font-bold uppercase text-foreground"
          id="partner-document-heading"
        >
          {t("partner.legalStep.verificationDocumentHeading")}{" "}
          <span className="text-error">*</span>
        </h2>
        <Controller
          control={control}
          name="businessLicenseDocumentMediaId"
          render={({ field, fieldState }) => (
            <>
              <MediaDocumentUpload
                error={fieldState.error?.message}
                label={t("partner.legalStep.uploadLicenseLabel")}
                onChange={(upload) => {
                  field.onChange(upload?.mediaId ?? "");
                  field.onBlur();
                  onLicenseDocumentChange(upload);
                }}
                onUploadingChange={onLicenseUploadingChange}
                ref={field.ref}
                uploadFile={uploadBusinessLicense}
                value={licenseDocument}
              />
              <input name={field.name} type="hidden" value={field.value} />
            </>
          )}
        />
      </section>
    </div>
  );
}
