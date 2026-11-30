"use client";

import { useTranslations } from "next-intl";

export function AllEquipmentTileLabel() {
  const t = useTranslations("products.catalog");
  return (
    <span className="min-h-8 text-xs leading-4 sm:text-sm font-medium">
      {t("allEquipmentLine1")}
      <br />
      {t("allEquipmentLine2")}
    </span>
  );
}
