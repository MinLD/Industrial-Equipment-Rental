"use client";

import { Check, FileText } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";
import { useFormContext, useWatch } from "react-hook-form";

import {
  InformationReviewCard,
  InformationReviewList,
} from "@/components/forms/information-review-card";
import { AvatarWithSkeleton } from "@/components/ui/avatar-with-skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { getIntlLocale } from "@/i18n/locales";
import type { PartnerRegistrationFormValues } from "@/lib/validations/partner-registration";
import type { MediaDocumentReference } from "@/types/media";

type ConfirmationStepProps = {
  confirmed: boolean;
  disabled?: boolean;
  licenseDocument: MediaDocumentReference | null;
  logoPreviewUrl: string;
  onConfirmedChange: (confirmed: boolean) => void;
  onEdit: (step: "business" | "legal" | "contact") => void;
};

function formatDate(value: string | undefined, locale: string) {
  if (!value) return "";
  const [year, month, day] = value.split("-");
  if (!year || !month || !day) return value;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(getIntlLocale(locale), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

export function ConfirmationStep({
  confirmed,
  disabled,
  licenseDocument,
  logoPreviewUrl,
  onConfirmedChange,
  onEdit,
}: ConfirmationStepProps) {
  const t = useTranslations("account");
  const locale = useLocale();
  const { control } = useFormContext<PartnerRegistrationFormValues>();
  const values = useWatch({ control });
  const confirmationId = useId();
  const hintId = `${confirmationId}-hint`;
  const address = [values.address, values.ward, values.province]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(", ");

  return (
    <div className="mt-6 space-y-5">
      <InformationReviewCard
        disabled={disabled}
        onEdit={() => onEdit("business")}
        title={t("partner.confirmation.businessCardTitle")}
      >
        <div className="mb-6 flex min-w-0 items-center gap-4">
          <AvatarWithSkeleton
            alt={t("partner.confirmation.logoAlt")}
            className="size-12 shrink-0 rounded-lg border border-border/60"
            fallback={t("partner.confirmation.logoFallback")}
            fallbackClassName="rounded-lg bg-slate-50 text-sm"
            imageClassName="object-contain p-1"
            src={logoPreviewUrl}
          />
          <div className="min-w-0">
            <p className="break-words font-semibold text-foreground">{values.name}</p>
            <span className="mt-1 inline-block rounded bg-slate-100 px-2 py-0.5 text-xs text-muted-foreground">
              {t("partner.confirmation.supplierBadge")}
            </span>
          </div>
        </div>
        <InformationReviewList
          rows={[
            { label: t("partner.confirmation.taxCode"), value: values.taxCode },
            {
              label: t("partner.confirmation.establishedDate"),
              value: formatDate(values.establishedDate, locale),
            },
            {
              label: t("partner.confirmation.website"),
              value: values.website?.trim() ? (
                <a
                  className="text-blue-600 hover:underline"
                  href={values.website.trim()}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {values.website.trim()}
                </a>
              ) : undefined,
            },
            {
              label: t("partner.confirmation.description"),
              value: values.description?.trim(),
            },
          ]}
        />
      </InformationReviewCard>

      <InformationReviewCard
        disabled={disabled}
        onEdit={() => onEdit("legal")}
        title={t("partner.confirmation.legalCardTitle")}
      >
        <InformationReviewList
          rows={[
            {
              label: t("partner.confirmation.representative"),
              value: values.legalRepresentativeName,
            },
            {
              label: t("partner.confirmation.citizenId"),
              value:
                values.legalRepresentativeCitizenId?.trim() ||
                t("partner.confirmation.useAccountCitizenId"),
            },
            {
              label: t("partner.confirmation.licenseNumber"),
              value: values.businessLicenseNumber?.trim(),
            },
            {
              label: t("partner.confirmation.issuedDate"),
              value: formatDate(values.businessLicenseIssuedDate, locale),
            },
            {
              label: t("partner.confirmation.issuedPlace"),
              value: values.businessLicenseIssuedPlace?.trim(),
            },
          ]}
        />
        {licenseDocument ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 bg-slate-50 px-4 py-3 text-sm">
            <div className="flex min-w-0 items-center gap-3">
              <FileText aria-hidden="true" className="size-4 shrink-0 text-primary" />
              {licenseDocument.previewUrl ? (
                <a
                  className="min-w-0 break-all text-foreground hover:text-primary hover:underline"
                  href={licenseDocument.previewUrl}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {licenseDocument.originalFileName}
                </a>
              ) : (
                <span className="min-w-0 break-all">{licenseDocument.originalFileName}</span>
              )}
            </div>
            <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-success">
              <Check aria-hidden="true" className="size-3.5" />{" "}
              {t("partner.confirmation.uploaded")}
            </span>
          </div>
        ) : null}
      </InformationReviewCard>

      <InformationReviewCard
        disabled={disabled}
        onEdit={() => onEdit("contact")}
        title={t("partner.confirmation.contactCardTitle")}
      >
        <InformationReviewList
          rows={[
            { label: t("partner.confirmation.email"), value: values.contactEmail },
            { label: t("partner.confirmation.phone"), value: values.contactPhone },
            { label: t("partner.confirmation.address"), value: address },
          ]}
        />
      </InformationReviewCard>

      <div className="pt-1">
        <div className="flex items-start gap-3">
          <Checkbox
            aria-describedby={hintId}
            checked={confirmed}
            className="mt-0.5"
            disabled={disabled}
            id={confirmationId}
            onCheckedChange={(checked) => onConfirmedChange(checked === true)}
            type="button"
          />
          <label className="cursor-pointer text-sm leading-5 text-foreground" htmlFor={confirmationId}>
            {t("partner.confirmation.confirmLabel")}
          </label>
        </div>
        <p className="ml-7 mt-2 text-xs leading-5 text-muted-foreground" id={hintId}>
          {t("partner.confirmation.confirmHint")}
        </p>
      </div>

    </div>
  );
}
