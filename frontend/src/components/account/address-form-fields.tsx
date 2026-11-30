"use client";

import { useTranslations } from "next-intl";
import { useMemo } from "react";

import { ProvinceField } from "@/components/forms/province-field";
import { SearchableSelectField } from "@/components/forms/searchable-select-field";
import { TextField } from "@/components/forms/text-field";
import { VIETNAM_PROVINCES } from "@/lib/locations/vietnam-divisions";
import type { SaveRenterAddressRequest } from "@/types/renter-address";

export type AddressField = keyof SaveRenterAddressRequest;
export type AddressFieldErrors = Partial<Record<AddressField, string>>;

export const emptyAddress: SaveRenterAddressRequest = {
  province: "",
  addressDetail: "",
  recipientName: "",
  recipientPhone: "",
  provinceCode: "",
  wardCode: "",
};

export function getAddressFieldErrors(fieldErrors: Record<string, string[] | undefined>): AddressFieldErrors {
  return {
    province: fieldErrors.province?.[0],
    provinceCode: fieldErrors.provinceCode?.[0],
    wardCode: fieldErrors.wardCode?.[0],
    addressDetail: fieldErrors.addressDetail?.[0],
    recipientName: fieldErrors.recipientName?.[0],
    recipientPhone: fieldErrors.recipientPhone?.[0],
  };
}

export function AddressFormFields({
  disabled,
  draft,
  errors,
  idPrefix,
  onChange,
}: {
  disabled: boolean;
  draft: SaveRenterAddressRequest;
  errors: AddressFieldErrors;
  idPrefix: string;
  onChange: (field: AddressField, value: string) => void;
}) {
  const t = useTranslations("account");
  const provinces = useMemo(() => {
    if (draft.province && !VIETNAM_PROVINCES.some((item) => item.name === draft.province)) {
      return [
        ...VIETNAM_PROVINCES,
        { code: "saved-province", name: draft.province, wards: [] },
      ];
    }
    return VIETNAM_PROVINCES;
  }, [draft.province]);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          autoComplete="name"
          disabled={disabled}
          error={errors.recipientName}
          id={`${idPrefix}-recipient-name`}
          label={t("addresses.fields.recipientName")}
          maxLength={100}
          onChange={(event) => onChange("recipientName", event.target.value)}
          required
          value={draft.recipientName}
        />
        <TextField
          autoComplete="tel"
          disabled={disabled}
          error={errors.recipientPhone}
          id={`${idPrefix}-recipient-phone`}
          inputMode="tel"
          label={t("addresses.fields.recipientPhone")}
          onChange={(event) => onChange("recipientPhone", event.target.value)}
          placeholder={t("addresses.fields.recipientPhonePlaceholder")}
          required
          value={draft.recipientPhone}
        />
      </div>
      <ProvinceField
        disabled={disabled}
        error={errors.provinceCode ?? errors.province}
        id={`${idPrefix}-province`}
        onChange={(value) => {
          onChange("province", value);
          onChange("provinceCode", VIETNAM_PROVINCES.find((item) => item.name === value)?.code ?? "");
          onChange("wardCode", "");
        }}
        provinces={provinces}
        required
        value={draft.province}
      />
      <SearchableSelectField
        disabled={disabled || !draft.provinceCode}
        error={errors.wardCode}
        id={`${idPrefix}-ward`}
        label={t("addresses.fields.ward")}
        onChange={(value) => onChange("wardCode", value)}
        options={(VIETNAM_PROVINCES.find((item) => item.code === draft.provinceCode)?.wards ?? []).map((ward) => ({ value: ward.code, label: ward.name }))}
        placeholder={t("addresses.fields.wardPlaceholder")}
        required
        value={draft.wardCode ?? ""}
      />
      <TextField
        autoComplete="street-address"
        disabled={disabled}
        error={errors.addressDetail}
        id={`${idPrefix}-detail`}
        label={t("addresses.fields.addressDetail")}
        maxLength={200}
        onChange={(event) => onChange("addressDetail", event.target.value)}
        placeholder={t("addresses.fields.addressDetailPlaceholder")}
        required
        value={draft.addressDetail}
      />
    </>
  );
}
