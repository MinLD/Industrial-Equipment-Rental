"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  LoaderCircle,
  RotateCcw,
  Save,
  ShieldAlert,
} from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";

import { BusinessInformationStep } from "@/components/partner/business-information-step";
import { ContactInformationStep } from "@/components/partner/contact-information-step";
import { LegalInformationStep } from "@/components/partner/legal-information-step";
import { Button } from "@/components/ui/button";
import {
  partnerRegistrationSchema,
  type PartnerRegistrationFormValues,
} from "@/lib/validations/partner-registration";
import { updateOwnOrganizationAction } from "@/services/actions/organization-actions";
import {
  ORGANIZATION_STATUS,
  type OrganizationResponse,
} from "@/types/organization";
import type { MediaDocumentReference } from "@/types/media";
import { cn } from "@/utils/cn";

type OwnerOrganizationFormProps = {
  citizenId?: string | null;
  organization: OrganizationResponse;
};

function formatInitialDate(dateStr?: string | null) {
  if (!dateStr) return "";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr.slice(0, 10);
    return d.toISOString().slice(0, 10);
  } catch {
    return dateStr.slice(0, 10);
  }
}

function getInitialValues(
  org: OrganizationResponse,
  citizenId?: string | null,
): PartnerRegistrationFormValues {
  return {
    name: org.name ?? "",
    type: 1,
    taxCode: org.taxCode ?? "",
    establishedDate: formatInitialDate(org.establishedDate),
    website: org.website ?? "",
    logoMediaId: org.logoMediaId ?? "",
    description: org.description ?? "",
    businessLicenseNumber: org.businessLicenseNumber ?? "",
    businessLicenseIssuedDate: formatInitialDate(org.businessLicenseIssuedDate),
    businessLicenseIssuedPlace: org.businessLicenseIssuedPlace ?? "",
    legalRepresentativeName: org.legalRepresentativeName ?? "",
    legalRepresentativeCitizenId: citizenId ?? "",
    businessLicenseDocumentMediaId: org.businessLicenseDocumentMediaId ?? "",
    contactEmail: org.contactEmail ?? "",
    contactPhone: org.contactPhone ?? "",
    province: org.province ?? "",
    ward: org.ward ?? "",
    address: org.address ?? "",
  };
}

const STATUS_CONFIG = {
  [ORGANIZATION_STATUS.pending]: {
    labelKey: "account.orgForm.status.pending" as const,
    icon: Clock,
    badgeClass: "bg-warning/10 text-warning border-warning/20",
  },
  [ORGANIZATION_STATUS.active]: {
    labelKey: "account.orgForm.status.active" as const,
    icon: CheckCircle2,
    badgeClass: "bg-success/10 text-success border-success/20",
  },
  [ORGANIZATION_STATUS.rejected]: {
    labelKey: "account.orgForm.status.rejected" as const,
    icon: AlertCircle,
    badgeClass: "bg-error/10 text-error border-error/20",
  },
  [ORGANIZATION_STATUS.suspended]: {
    labelKey: "account.orgForm.status.suspended" as const,
    icon: ShieldAlert,
    badgeClass: "bg-muted text-muted-foreground border-border",
  },
} as const;

export function OwnerOrganizationForm({
  citizenId,
  organization,
}: OwnerOrganizationFormProps) {
  const t = useTranslations("own");
  const [logoPreviewUrl, setLogoPreviewUrl] = useState(organization.logoUrl ?? "");
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isUploadingLicense, setIsUploadingLicense] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const initialLicenseDocument: MediaDocumentReference | null =
    organization.businessLicenseDocumentMediaId
      ? {
          mediaId: organization.businessLicenseDocumentMediaId,
          originalFileName: t("account.orgForm.currentLicenseFilename"),
          previewUrl: organization.businessLicenseDocumentUrl ?? "",
        }
      : null;

  const [licenseDocument, setLicenseDocument] =
    useState<MediaDocumentReference | null>(initialLicenseDocument);

  const form = useForm<PartnerRegistrationFormValues>({
    resolver: zodResolver(partnerRegistrationSchema),
    defaultValues: getInitialValues(organization, citizenId),
  });

  const {
    formState: { isDirty },
    handleSubmit,
    reset,
  } = form;

  async function onSubmit(values: PartnerRegistrationFormValues) {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const result = await updateOwnOrganizationAction(organization.id, values);
      if (!result.success) {
        throw new Error(result.error.message);
      }
      toast.success(t("account.orgForm.toastSuccess"));
      reset(values);
    } catch (error) {
      toast.error(
        error instanceof Error && error.message
          ? error.message
          : t("account.orgForm.toastError"),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleReset() {
    reset(getInitialValues(organization, citizenId));
    setLogoPreviewUrl(organization.logoUrl ?? "");
    setLicenseDocument(initialLicenseDocument);
  }

  const statusInfo =
    STATUS_CONFIG[organization.status as keyof typeof STATUS_CONFIG] ??
    STATUS_CONFIG[ORGANIZATION_STATUS.pending];
  const StatusIcon = statusInfo.icon;

  return (
    <section className="flex flex-col rounded-lg border border-border bg-background p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-xl font-bold text-foreground">
            {t("account.orgForm.title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("account.orgForm.description")}
          </p>
        </div>

        <div
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold",
            statusInfo.badgeClass,
          )}
        >
          <StatusIcon className="size-3.5" />
          <span>{t(statusInfo.labelKey)}</span>
        </div>
      </div>

      <FormProvider {...form}>
        <form className="mt-6 space-y-10" onSubmit={handleSubmit(onSubmit)}>
          {/* Section 1: Địa chỉ & Thông tin liên hệ (Ưu tiên theo yêu cầu của Owner) */}
          <div className="space-y-4 rounded-lg border border-border bg-card p-5">
            <div className="border-b border-border/60 pb-3">
              <h2 className="text-base font-semibold text-foreground">
                {t("account.orgForm.sections.contactTitle")}
              </h2>
              <p className="text-xs text-muted-foreground">
                {t("account.orgForm.sections.contactDescription")}
              </p>
            </div>
            <ContactInformationStep />
          </div>

          {/* Section 2: Thông tin doanh nghiệp */}
          <div className="space-y-4 rounded-lg border border-border bg-card p-5">
            <div className="border-b border-border/60 pb-3">
              <h2 className="text-base font-semibold text-foreground">
                {t("account.orgForm.sections.businessTitle")}
              </h2>
              <p className="text-xs text-muted-foreground">
                {t("account.orgForm.sections.businessDescription")}
              </p>
            </div>
            <BusinessInformationStep
              isUploadingLogo={isUploadingLogo}
              logoPreviewUrl={logoPreviewUrl}
              onLogoPreviewChange={setLogoPreviewUrl}
              onLogoUploadingChange={setIsUploadingLogo}
            />
          </div>

          {/* Section 3: Thông tin pháp lý & Giấy tờ */}
          <div className="space-y-4 rounded-lg border border-border bg-card p-5">
            <div className="border-b border-border/60 pb-3">
              <h2 className="text-base font-semibold text-foreground">
                {t("account.orgForm.sections.legalTitle")}
              </h2>
              <p className="text-xs text-muted-foreground">
                {t("account.orgForm.sections.legalDescription")}
              </p>
            </div>
            <LegalInformationStep
              licenseDocument={licenseDocument}
              onLicenseDocumentChange={setLicenseDocument}
              onLicenseUploadingChange={setIsUploadingLicense}
            />
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-5">
            {isDirty ? (
              <Button
                disabled={isSubmitting}
                onClick={handleReset}
                type="button"
                variant="secondary"
              >
                <RotateCcw className="size-4" />
                {t("common.cancelChanges")}
              </Button>
            ) : null}
            <Button
              disabled={isSubmitting || isUploadingLogo || isUploadingLicense || !isDirty}
              type="submit"
            >
              {isSubmitting ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {isSubmitting ? t("common.saving") : t("common.saveChanges")}
            </Button>
          </div>
        </form>
      </FormProvider>
    </section>
  );
}
