"use client";

import { useTranslations } from "next-intl";

export function ProductUnavailableOverlay() {
  const t = useTranslations("products.card");

  return (
    <div className="absolute inset-0 grid place-items-center bg-black/55 px-1">
      <span className="rounded bg-black/75 px-2 py-1 text-center text-sm font-extrabold uppercase text-white sm:px-3 sm:text-xl">
        {t("unavailable")}
      </span>
    </div>
  );
}
