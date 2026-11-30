"use client";

import { useTranslations } from "next-intl";
import { forwardRef, useMemo, type ComponentPropsWithoutRef } from "react";

import { SearchableSelectField } from "@/components/forms/searchable-select-field";
import {
  VIETNAM_PROVINCES,
  type Province,
} from "@/lib/locations/vietnam-divisions";

type ProvinceFieldProps = Omit<
  ComponentPropsWithoutRef<typeof SearchableSelectField>,
  "label" | "options"
> & {
  label?: string;
  provinces?: readonly Province[];
};

// Use codes inside the dropdown and return province names to the form.
export const ProvinceField = forwardRef<HTMLButtonElement, ProvinceFieldProps>(
  (
    {
      label,
      onChange,
      placeholder,
      provinces = VIETNAM_PROVINCES,
      value,
      ...props
    },
    ref,
  ) => {
    const tForms = useTranslations("common.forms");
    const province = provinces.find((item) => item.name === value);
    const options = useMemo(
      () => provinces.map((item) => ({ label: item.name, value: item.code })),
      [provinces],
    );

    return (
      <SearchableSelectField
        {...props}
        label={label ?? tForms("provinceLabel")}
        onChange={(code) => {
          const selected = provinces.find((item) => item.code === code);
          if (selected) onChange(selected.name);
        }}
        options={options}
        placeholder={placeholder ?? tForms("provincePlaceholder")}
        ref={ref}
        value={province?.code ?? ""}
      />
    );
  },
);

ProvinceField.displayName = "ProvinceField";
