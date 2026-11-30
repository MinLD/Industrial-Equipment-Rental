"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { useProductBrowseNavigation } from "@/hooks/use-product-browse-navigation";

export function ProductRefreshButton() {
  const t = useTranslations("products.common");
  const { isPending, refresh } = useProductBrowseNavigation();
  return (
    <Button disabled={isPending} onClick={refresh} size="sm" type="button">
      {isPending ? t("loading") : t("retry")}
    </Button>
  );
}
