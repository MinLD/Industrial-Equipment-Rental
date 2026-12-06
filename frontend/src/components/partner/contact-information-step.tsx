"use client";

import { MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import { useFormContext } from "react-hook-form";

import { ProvinceWardFormFields } from "@/components/forms/province-ward-form-fields";
import { TextField } from "@/components/forms/text-field";
import type { PartnerRegistrationFormValues } from "@/lib/validations/partner-registration";
import { cn } from "@/utils/cn";

export function ContactInformationStep({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("account");
  const {
    control,
    formState: { errors },
    register,
  } = useFormContext<PartnerRegistrationFormValues>();

  return (
    <div className={cn("mt-8 space-y-8", compact && "mt-0 space-y-5")}>
      <section aria-labelledby="partner-contact-heading" className={compact ? "space-y-3" : "space-y-4"}>
        <h2
          className="text-sm font-semibold text-foreground"
          id="partner-contact-heading"
        >
          {t("partner.contactStep.contactHeading")}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            autoComplete="email"
            error={errors.contactEmail?.message}
            id="partner-contact-email"
            label={t("partner.contactStep.contactEmailLabel")}
            maxLength={254}
            placeholder="contact@company.vn"
            required
            type="email"
            {...register("contactEmail")}
          />
          <TextField
            autoComplete="tel"
            error={errors.contactPhone?.message}
            id="partner-contact-phone"
            label={t("partner.contactStep.contactPhoneLabel")}
            maxLength={12}
            placeholder="0901234567"
            required
            type="tel"
            {...register("contactPhone")}
          />
        </div>
      </section>
      <section aria-labelledby="partner-address-heading" className={compact ? "space-y-3" : "space-y-4"}>
        <h2
          className="text-sm font-semibold text-foreground"
          id="partner-address-heading"
        >
          {t("partner.contactStep.addressHeading")}
        </h2>
        <ProvinceWardFormFields
          control={control}
          idPrefix="partner-address"
          provinceName="province"
          required
          wardName="ward"
        />
        <TextField
          autoComplete="street-address"
          error={errors.address?.message}
          id="partner-address-detail"
          label={t("partner.contactStep.addressDetailLabel")}
          leftIcon={<MapPin className="size-4" />}
          maxLength={250}
          placeholder={t("partner.contactStep.addressDetailPlaceholder")}
          required
          {...register("address")}
        />
      </section>
    </div>
  );
}
