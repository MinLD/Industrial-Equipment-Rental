"use client";

import { useEffect, useState } from "react";
import { Building2, Mail, Phone, Star } from "lucide-react";
import { useTranslations } from "next-intl";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getReviewSummary } from "@/services/review-service";
import type { SupplierContactResponse } from "@/types/organization";
import type { ReviewSummaryResponse } from "@/types/review";

export function ProductOrganizationCard({
  organization,
  supplierId,
  initialSummary = null,
}: {
  organization: SupplierContactResponse;
  supplierId?: string | null;
  initialSummary?: ReviewSummaryResponse | null;
}) {
  const t = useTranslations("products.detail.organization");
  const name = organization.name || t("defaultName");
  const phone = organization.contactPhone?.trim();
  const email = organization.contactEmail?.trim();
  const hotline = phone && !/^0{6,}\d*$/.test(phone) ? phone : null;
  const emailAddress = email && !email.toLowerCase().endsWith(".example") ? email : null;
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();

  const [summary, setSummary] = useState<ReviewSummaryResponse | null>(
    initialSummary,
  );

  useEffect(() => {
    if (!supplierId || initialSummary) return;
    let isMounted = true;
    getReviewSummary("supplier", supplierId)
      .then((res) => {
        if (isMounted && res) {
          setSummary(res);
        }
      })
      .catch(() => {
        // Ignore error
      });
    return () => {
      isMounted = false;
    };
  }, [initialSummary, supplierId]);

  const hasRating =
    summary && summary.averageRating !== null && summary.averageRating > 0;

  return (
    <section
      aria-label={t("sectionAria")}
      className="bg-card p-4 sm:px-6 sm:py-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar className="size-13 shrink-0 rounded-xl border border-border shadow-xs sm:size-14">
            {organization.logoUrl ? (
              <AvatarImage alt={name} src={organization.logoUrl} />
            ) : null}
            <AvatarFallback className="rounded-xl bg-hover-accent text-base font-bold text-primary sm:text-lg">
              {initials || <Building2 className="size-6" />}
            </AvatarFallback>
          </Avatar>

          <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-foreground sm:text-lg">
                {name}
              </h2>
              {hasRating ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-hover-accent px-2 py-0.5 text-xs font-semibold text-primary-foreground">
                  <Star
                    className="size-3.5 fill-primary text-primary-foreground"
                    aria-hidden="true"
                  />
                  <span>{Number(summary.averageRating).toFixed(1)}</span>
                  <span className="text-muted-foreground">
                    ({summary.reviewCount})
                  </span>
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 text-xs text-muted-foreground">
              {hotline ? (
                <span className="inline-flex items-center gap-1.5">
                  <Phone
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-primary"
                  />
                  <strong className="font-semibold text-foreground">
                    {t("hotline")}
                  </strong>
                  <a
                    className="hover:text-primary hover:underline"
                    href={`tel:${hotline}`}
                  >
                    {hotline}
                  </a>
                </span>
              ) : null}
              {emailAddress ? (
                <span className="inline-flex items-center gap-1.5">
                  <Mail
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-primary"
                  />
                  <strong className="font-semibold text-foreground">
                    {t("email")}
                  </strong>
                  <a
                    className="hover:text-primary hover:underline"
                    href={`mailto:${emailAddress}`}
                  >
                    {emailAddress}
                  </a>
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
