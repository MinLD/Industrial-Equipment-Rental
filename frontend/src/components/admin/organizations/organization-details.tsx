"use client";

import { ExternalLink, FileText, Pencil } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { TextField } from "@/components/forms/text-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { OrganizationStatusBadge } from "@/components/organization/organization-status-badge";
import { AvatarWithSkeleton } from "@/components/ui/avatar-with-skeleton";
import { Button } from "@/components/ui/button";
import { formatAdminOrgDate } from "@/components/admin/admin-format";
import type { AdminOrganizationDetail } from "@/types/admin-organizations";
import {
  getOrganizationInitials,
  getOrganizationWebsiteUrl,
} from "@/utils/organization";
import { getOrganizationTypeLabelI18n } from "./organizations-table-columns";

export function OrganizationDetails({
  onRefresh,
  organization,
}: {
  onRefresh: () => void;
  organization: AdminOrganizationDetail;
}) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const websiteUrl = getOrganizationWebsiteUrl(organization.website);
  const documentUrl = getOrganizationWebsiteUrl(organization.businessLicenseDocumentUrl);
  const documentExpiresAt = organization.businessLicenseDocumentUrlExpiresAtUtc
    ? new Date(organization.businessLicenseDocumentUrlExpiresAtUtc).getTime()
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-center gap-3 rounded border border-border bg-muted/40 p-5 text-center">
        <AvatarWithSkeleton
          alt={organization.name ?? t("organizations.logoAlt")}
          className="size-20 rounded-lg bg-background"
          fallback={getOrganizationInitials(organization.name)}
          fallbackClassName="rounded-lg text-xl font-bold"
          src={organization.logoUrl}
        />
        <p className="break-words text-base font-bold">
          {organization.name || t("organizations.unnamed")}
        </p>
        <OrganizationStatusBadge status={organization.status} />
      </div>

      <DetailSection title={t("organizations.details.businessSection")}>
        <div className="col-span-full">
          <TextField
            id="organization-name"
            label={t("organizations.details.organizationName")}
            readOnly
            rightElement={
              <Button
                aria-label={t("organizations.details.renameAria")}
                disabled
                size="icon"
                title={t("organizations.details.renameAria")}
                type="button"
                variant="ghost"
              >
                <Pencil className="size-4" />
              </Button>
            }
            value={organization.name || "—"}
          />
        </div>
        <DetailField id="id" label={t("organizations.details.organizationId")} value={organization.id} />
        <DetailField id="slug" label={t("common.slug")} value={organization.slug} />
        <DetailField
          id="type"
          label={t("organizations.details.organizationType")}
          value={getOrganizationTypeLabelI18n(organization.type, t)}
        />
        <DetailField id="tax-code" label={t("organizations.details.taxCode")} value={organization.taxCode} />
        <DetailField
          id="established-date"
          label={t("organizations.details.establishedDate")}
          value={formatAdminOrgDate(organization.establishedDate, locale, false)}
        />
        <DetailField
          id="created-date"
          label={t("organizations.details.createdDate")}
          value={formatAdminOrgDate(organization.createdAtUtc, locale)}
        />
        <div className="col-span-full">
          <TextField
            id="organization-website"
            label={t("organizations.details.website")}
            readOnly
            rightElement={websiteUrl ? (
              <Button asChild aria-label={t("organizations.details.openWebsiteAria")} size="icon" variant="ghost">
                <a href={websiteUrl} rel="noopener noreferrer" target="_blank"><ExternalLink className="size-4" /></a>
              </Button>
            ) : undefined}
            value={organization.website || "—"}
          />
        </div>
        <div className="col-span-full">
          <TextareaField id="organization-description" label={t("common.description")} readOnly rows={4} value={organization.description || "—"} />
        </div>
      </DetailSection>

      <DetailSection title={t("organizations.details.legalSection")}>
        <DetailField id="representative" label={t("organizations.details.legalRepresentative")} value={organization.legalRepresentativeName} />
        <DetailField id="license-number" label={t("organizations.details.licenseNumber")} value={organization.businessLicenseNumber} />
        <DetailField
          id="license-date"
          label={t("organizations.details.licenseIssuedDate")}
          value={formatAdminOrgDate(organization.businessLicenseIssuedDate, locale, false)}
        />
        <DetailField id="license-place" label={t("organizations.details.licenseIssuedPlace")} value={organization.businessLicenseIssuedPlace} />
        <div className="col-span-full space-y-2 rounded border border-border bg-muted/30 p-4">
          <p className="text-xs font-semibold uppercase">{t("organizations.details.businessLicense")}</p>
          {documentUrl ? (
            <Button asChild size="sm" variant="secondary">
              <a
                href={documentUrl}
                onClick={(event) => {
                  if (documentExpiresAt !== null && documentExpiresAt <= Date.now()) {
                    event.preventDefault();
                    onRefresh();
                  }
                }}
                rel="noopener noreferrer"
                target="_blank"
              >
                <FileText className="size-4" />
                {t("organizations.details.viewBusinessLicense")}
                <ExternalLink className="size-3.5" />
              </a>
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">{t("organizations.details.noBusinessLicense")}</p>
          )}
        </div>
      </DetailSection>

      <DetailSection title={t("organizations.details.contactSection")}>
        <DetailField id="email" label={t("organizations.details.contactEmail")} value={organization.contactEmail} />
        <DetailField id="phone" label={t("organizations.details.contactPhone")} value={organization.contactPhone} />
        <DetailField id="province" label={t("organizations.details.province")} value={organization.province} />
        <DetailField id="ward" label={t("organizations.details.ward")} value={organization.ward} />
        <div className="col-span-full"><DetailField id="address" label={t("organizations.details.address")} value={organization.address} /></div>
      </DetailSection>

      <DetailSection title={t("organizations.details.reviewSection")}>
        <DetailField
          id="reviewed-date"
          label={t("organizations.details.reviewedDate")}
          value={formatAdminOrgDate(organization.reviewedAtUtc, locale)}
        />
        {organization.rejectionReason?.trim() ? (
          <div className="col-span-full">
            <TextareaField
              id="organization-rejection-reason"
              label={t("organizations.details.rejectionReason")}
              readOnly
              rows={3}
              value={organization.rejectionReason}
            />
          </div>
        ) : null}
      </DetailSection>
    </div>
  );
}

function DetailSection({ children, title }: { children: ReactNode; title: string }) {
  return (
    <section className="space-y-4">
      <h3 className="text-sm font-bold">{title}</h3>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function DetailField({ id, label, value }: { id: string; label: string; value?: string | null }) {
  return <TextField id={`organization-${id}`} label={label} readOnly value={value || "—"} />;
}
