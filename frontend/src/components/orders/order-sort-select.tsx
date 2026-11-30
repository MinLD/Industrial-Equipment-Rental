"use client";

import { useTranslations } from "next-intl";

import { normalizeRentalSort, type RentalSort } from "@/lib/validations/rental-sort";

export function OrderSortSelect({
  value,
  onValueChange,
}: {
  value: RentalSort;
  onValueChange: (value: RentalSort) => void;
}) {
  const t = useTranslations("orders");
  return (
    <select
      aria-label={t("sort.ariaLabel")}
      className="h-10 w-full cursor-pointer rounded border border-input bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary sm:w-40"
      onChange={(event) => onValueChange(normalizeRentalSort(event.target.value))}
      value={value}
    >
      <option value="NEWEST">{t("sort.newest")}</option>
      <option value="OLDEST">{t("sort.oldest")}</option>
    </select>
  );
}
