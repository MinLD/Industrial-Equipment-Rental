import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/empty-state";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";

export default async function ProductNotFound() {
  const t = await getTranslations("products.detail");
  return (
    <Container className="py-12">
      <EmptyState
        title={t("notFoundTitle")}
        description={t("notFoundDescription")}
        action={
          <Button asChild variant="secondary">
            <Link href="/search">{t("browseOther")}</Link>
          </Button>
        }
      />
    </Container>
  );
}
