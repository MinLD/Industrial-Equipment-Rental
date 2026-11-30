"use client";

import { useTranslations } from "next-intl";

import { ErrorState } from "@/components/error-state";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";

export default function ProductDetailError({ retry }: { retry: () => void }) {
  const t = useTranslations("products");
  return (
    <Container className="py-12">
      <ErrorState
        title={t("detail.errorTitle")}
        description={t("detail.errorDescription")}
        action={<Button onClick={retry}>{t("common.retry")}</Button>}
      />
    </Container>
  );
}
