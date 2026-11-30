"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

export function ProductSearchAgainButton() {
  const t = useTranslations("products.browse");
  return (
    <Button
      className="rounded-full px-6"
      onClick={() => {
        const input = document.querySelector<HTMLInputElement>(
          "[data-equipment-search-input]",
        );
        input?.scrollIntoView({ block: "center", behavior: "smooth" });
        input?.focus();
        input?.select();
      }}
      type="button"
    >
      {t("searchAgain")}
    </Button>
  );
}
