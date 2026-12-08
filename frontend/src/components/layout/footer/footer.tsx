import Link from "next/link";
import { ArrowUpRight, Mail } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Container } from "@/components/layout/container";
import { HomeLink } from "@/components/layout/home-link";
import { BrandLogo } from "@/components/brand/brand-logo";
import { BRAND_NAME, SUPPORT_EMAIL } from "@/lib/brand";

import {
  FOOTER_LEGAL_LINKS,
  FOOTER_PARTNER_LINKS,
  FOOTER_SUPPORT_LINKS,
} from "./footer.data";

export async function Footer() {
  const t = await getTranslations("navigation");
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-border/15 bg-navy text-navy-foreground">
      <Container>
        <div className="grid gap-8 py-8 md:grid-cols-2 md:gap-x-12 lg:grid-cols-[1.2fr_1fr_0.9fr] lg:gap-x-16 lg:py-10">
          <section
            aria-labelledby="footer-brand-heading"
            className="min-w-0 md:col-span-2 lg:col-span-1"
          >
            <h2 id="footer-brand-heading">
              <HomeLink className="inline-block text-2xl font-bold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
                <BrandLogo
                  caption={false}
                  className="text-navy-foreground [&>span:first-child]:text-navy-foreground"
                />
              </HomeLink>
            </h2>
            <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-navy-foreground/75">
              {t("brand.taglineUpper")}
            </p>
            <p className="mt-4 max-w-md text-sm leading-6 text-navy-foreground/80">
              {t("footer.description")}
            </p>
          </section>

          <nav aria-labelledby="footer-support-heading" className="min-w-0">
            <h2
              className="text-xs font-bold uppercase tracking-wider text-navy-foreground"
              id="footer-support-heading"
            >
              {t("footer.supportHeading")}
            </h2>
            <ul className="mt-5 space-y-3 text-sm leading-5 text-navy-foreground/80">
              {FOOTER_SUPPORT_LINKS.map((link) => {
                const label = t(`footer.links.${link.labelKey}`);
                return (
                  <li key={link.href}>
                    {link.available === false ? (
                      <span
                        aria-disabled="true"
                        title={t("footer.updatingTooltip")}
                      >
                        {label}
                      </span>
                    ) : (
                      <Link
                        className="transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
                        href={link.href}
                      >
                        {label}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="min-w-0 space-y-7">
            <nav aria-labelledby="footer-partner-heading">
              <h2
                className="text-xs font-bold uppercase tracking-wider text-navy-foreground"
                id="footer-partner-heading"
              >
                {t("footer.partnerHeading")}
              </h2>
              <ul className="mt-5 space-y-3 text-sm leading-5 text-navy-foreground/80">
                {FOOTER_PARTNER_LINKS.map((link) => (
                  <li key={link.href}>
                    <Link
                      className="inline-flex items-center gap-2 transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
                      href={link.href}
                    >
                      {t(`footer.links.${link.labelKey}`)}
                      <ArrowUpRight
                        aria-hidden="true"
                        className="size-3.5 shrink-0"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            {SUPPORT_EMAIL ? (
              <section aria-labelledby="footer-contact-heading">
                <h2
                  className="text-xs font-bold uppercase tracking-wider text-navy-foreground"
                  id="footer-contact-heading"
                >
                  {t("footer.contactHeading")}
                </h2>
                <a
                  className="group mt-4 flex min-w-0 items-center gap-3 rounded-lg border border-border/15 bg-surface/5 p-3.5 transition-colors hover:border-primary/50 hover:bg-surface/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
                  href={`mailto:${SUPPORT_EMAIL}`}
                >
                  <span className="grid size-10 shrink-0 place-items-center">
                    <Mail aria-hidden="true" className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-navy-foreground/70">
                      {t("footer.supportEmailLabel")}
                    </span>
                    <span className="mt-1 block break-all text-sm font-medium transition-colors group-hover:text-primary-ink">
                      {SUPPORT_EMAIL}
                    </span>
                  </span>
                  <ArrowUpRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-navy-foreground/40 transition-colors group-hover:text-primary-ink"
                  />
                </a>
              </section>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-border/15 py-5 text-xs leading-5 text-navy-foreground/75 lg:flex-row lg:items-center lg:justify-between">
          <p>© {currentYear} {BRAND_NAME}.</p>
          <nav aria-label={t("footer.legalNavAriaLabel")}>
            <ul className="flex flex-wrap gap-x-5 gap-y-2">
              {FOOTER_LEGAL_LINKS.map((link) => {
                const label = t(`footer.links.${link.labelKey}`);
                return (
                  <li key={link.href}>
                    {link.available === false ? (
                      <span
                        aria-disabled="true"
                        title={t("footer.updatingTooltip")}
                      >
                        {label}
                      </span>
                    ) : (
                      <Link
                        className="transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
                        href={link.href}
                      >
                        {label}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </Container>
    </footer>
  );
}
