import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Container } from "@/components/layout/container";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { BuildingComplex, Truck } from "lucide-react";

export async function TopBar() {
  const t = await getTranslations("navigation.topBar");

  return (
    <div className="bg-navy text-navy-foreground">
      <Container className="flex h-8 items-center justify-between gap-4 text-xs">
        <div className="flex min-w-0 items-center gap-2 text-navy-foreground/75 font-medium">
          <span className="hidden sm:inline">{t("tagline")}</span>
        </div>

        <div className="flex items-center gap-1.5 md:hidden">
          <LanguageSwitcher variant="topbar" />
          <Link
            aria-label={t("orderLookup")}
            className="inline-flex size-7 items-center justify-center rounded text-navy-foreground transition-colors hover:bg-surface/10 hover:text-primary"
            href="/orders/lookup"
            title={t("orderLookup")}
          >
            <Truck size={15} />
          </Link>
          <Link
            aria-label={t("partnerRegister")}
            className="inline-flex size-7 items-center justify-center rounded text-navy-foreground transition-colors hover:bg-surface/10 hover:text-primary"
            href="/partner"
            title={t("partnerRegister")}
          >
            <BuildingComplex size={15} />
          </Link>
        </div>

        <div className="hidden items-center gap-5 md:flex">
          <Link
            className="inline-flex items-center gap-1.5 transition-opacity hover:opacity-80"
            href="/orders/lookup"
          >
            <Truck size={15} />
            {t("orderLookup")}
          </Link>
          <Link
            className="inline-flex items-center gap-1.5 transition-opacity hover:opacity-80"
            href="/partner"
          >
            <BuildingComplex size={15} />
            {t("partnerRegister")}
          </Link>
          <LanguageSwitcher variant="topbar" />
        </div>
      </Container>
    </div>
  );
}
