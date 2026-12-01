import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Container } from "@/components/layout/container";
import { BRAND_NAME, SUPPORT_EMAIL } from "@/lib/brand";
import {
  getLocalizedPolicyData,
  POLICY_NAV_PAGES,
  type PolicyData,
  type PolicySlug,
} from "./policy-data";

type PolicyPageViewProps = {
  data?: PolicyData;
  slug?: PolicySlug;
};

export async function PolicyPageView({ data, slug }: PolicyPageViewProps) {
  const t = await getTranslations("legal");
  const resolvedSlug = slug ?? data?.slug;
  const resolvedData = resolvedSlug
    ? await getLocalizedPolicyData(resolvedSlug)
    : data;

  if (!resolvedData) {
    return null;
  }

  const {
    slug: activeSlug,
    title,
    lastUpdated,
    shortDescription,
    introParagraph,
    coreHighlights,
    sections,
  } = resolvedData;

  return (
    <article className="min-h-screen bg-background py-8 sm:py-12">
      <Container className="max-w-4xl">
        {/* Breadcrumb */}
        <nav
          aria-label={t("ui.breadcrumbAriaLabel")}
          className="mb-8 text-xs text-muted-foreground"
        >
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link className="transition-colors hover:text-primary" href="/">
                {t("ui.home")}
              </Link>
            </li>
            <li aria-hidden="true" className="text-muted-foreground/60">
              /
            </li>
            <li>
              <span className="text-muted-foreground">
                {t("ui.sectionBreadcrumb")}
              </span>
            </li>
            <li aria-hidden="true" className="text-muted-foreground/60">
              /
            </li>
            <li aria-current="page" className="font-medium text-foreground">
              {title}
            </li>
          </ol>
        </nav>

        {/* Hero Section inspired by Zinley */}
        <header className="mb-10 text-center">
          <h1 className="font-serif italic text-4xl sm:text-5xl md:text-6xl font-normal tracking-tight text-foreground">
            {title}
          </h1>

          <p className="mt-4 text-xs sm:text-sm text-muted-foreground">
            {t("ui.lastUpdated", { date: lastUpdated })}
          </p>

          <p className="mx-auto mt-3 max-w-2xl text-xs sm:text-sm leading-relaxed text-muted-foreground/80">
            {shortDescription}
          </p>
        </header>

        {/* Top Policy Switcher (Pill tabs) */}
        <nav
          aria-label={t("ui.policySwitcherAriaLabel")}
          className="mb-10 border-y border-border/60 py-3"
        >
          <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs sm:text-sm no-scrollbar">
            {POLICY_NAV_PAGES.map((page) => {
              const isActive = page.slug === activeSlug;
              return (
                <Link
                  key={page.slug}
                  href={page.href}
                  className={`inline-flex shrink-0 items-center rounded-full px-3.5 py-1.5 font-medium transition-colors ${
                    isActive
                      ? "bg-foreground text-background shadow-xs"
                      : "bg-surface/50 text-muted-foreground hover:bg-surface/80 hover:text-foreground"
                  }`}
                >
                  {t(`pages.${page.slug}.navLabel`)}
                </Link>
              );
            })}
          </div>
        </nav>

        {/* In-page Anchor Navigation (Jump to section) */}
        <nav
          aria-label={t("ui.tocAriaLabel")}
          className="mb-10 rounded-xl bg-surface/40 p-4 border border-border/50 text-xs sm:text-sm"
        >
          <div className="font-semibold text-foreground mb-2.5">
            {t("ui.tocHeading")}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-muted-foreground">
            <a
              href="#nhung-dieu-cot-loi"
              className="hover:text-primary transition-colors underline decoration-border underline-offset-4 hover:decoration-primary"
            >
              {t("ui.coreHighlightsHeading")}
            </a>
            {sections.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                className="hover:text-primary transition-colors underline decoration-border underline-offset-4 hover:decoration-primary"
              >
                {section.title}
              </a>
            ))}
          </div>
        </nav>

        {/* Core Highlights */}
        <section
          id="nhung-dieu-cot-loi"
          className="scroll-mt-24 space-y-4"
        >
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {t("ui.coreHighlightsHeading")}
          </h2>

          <p className="text-sm sm:text-base leading-relaxed text-foreground/85">
            {introParagraph}
          </p>

          <ul className="mt-5 space-y-3.5 text-sm sm:text-base leading-relaxed text-foreground/85">
            {coreHighlights.map((highlight, index) => (
              <li key={index} className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className="mt-2.5 size-1.5 shrink-0 rounded-full bg-foreground"
                />
                <span>
                  <strong className="font-semibold text-foreground">
                    {highlight.title}:
                  </strong>{" "}
                  {highlight.description}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <hr className="my-10 sm:my-12 border-border/70" />

        {/* Numbered Sections */}
        <div className="space-y-12">
          {sections.map((section) => (
            <section
              key={section.id}
              id={section.id}
              className="scroll-mt-24 space-y-5"
            >
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground pb-3 border-b border-border/80">
                {section.title}
              </h2>

              <ul className="space-y-4 text-sm sm:text-base leading-relaxed text-foreground/85">
                {section.items.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-2.5 size-1.5 shrink-0 rounded-full bg-foreground"
                    />
                    <span>
                      <strong className="font-semibold text-foreground">
                        {item.title}:
                      </strong>{" "}
                      {item.content}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        {/* Operator & Contact Box */}
        <section
          aria-labelledby="responsible-entity-heading"
          className="mt-14 rounded-xl border border-border/80 bg-surface/60 p-6 sm:p-7 shadow-xs space-y-2.5"
        >
          <h3
            id="responsible-entity-heading"
            className="font-semibold text-foreground text-sm sm:text-base"
          >
            {t("ui.operatorHeading")}
          </h3>
          {SUPPORT_EMAIL ? (
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
              {t("ui.supportPrompt")}{" "}
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="font-medium text-primary underline underline-offset-2 hover:opacity-80"
              >
                {SUPPORT_EMAIL}
              </a>
            </p>
          ) : null}
          <p className="text-xs sm:text-sm text-muted-foreground">
            {t("ui.officialWebsite")}{" "}
            <Link href="/" className="font-medium text-primary underline underline-offset-2">{BRAND_NAME}</Link>
          </p>
        </section>
      </Container>
    </article>
  );
}
