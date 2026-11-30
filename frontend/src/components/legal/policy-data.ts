import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import viLegal from "@/messages/vi/legal.json";

export type PolicySlug = keyof typeof viLegal.pages;

export type PolicyItem = {
  title: string;
  content: string;
};

export type PolicySection = {
  id: string;
  title: string;
  items: readonly PolicyItem[];
};

export type PolicyCoreHighlight = {
  title: string;
  description: string;
};

export type PolicyData = {
  slug: PolicySlug;
  title: string;
  lastUpdated: string;
  shortDescription: string;
  introParagraph: string;
  coreHighlights: readonly PolicyCoreHighlight[];
  sections: readonly PolicySection[];
};

export type PolicyPageMeta = {
  slug: PolicySlug;
  label: string;
  href: string;
  category: "support" | "legal";
};

export const POLICY_NAV_PAGES: readonly PolicyPageMeta[] = [
  {
    slug: "rental-guide",
    label: viLegal.pages["rental-guide"].navLabel,
    href: "/rental-guide",
    category: "support",
  },
  {
    slug: "rental-policy",
    label: viLegal.pages["rental-policy"].navLabel,
    href: "/rental-policy",
    category: "support",
  },
  {
    slug: "payment-policy",
    label: viLegal.pages["payment-policy"].navLabel,
    href: "/payment-policy",
    category: "support",
  },
  {
    slug: "cancellation-policy",
    label: viLegal.pages["cancellation-policy"].navLabel,
    href: "/cancellation-policy",
    category: "support",
  },
  {
    slug: "complaint-policy",
    label: viLegal.pages["complaint-policy"].navLabel,
    href: "/complaint-policy",
    category: "support",
  },
  {
    slug: "terms",
    label: viLegal.pages.terms.navLabel,
    href: "/terms",
    category: "legal",
  },
  {
    slug: "privacy",
    label: viLegal.pages.privacy.navLabel,
    href: "/privacy",
    category: "legal",
  },
] as const;

type LocalizedLegalPage = {
  navLabel: string;
  metaTitle: string;
  metaDescription: string;
  title: string;
  lastUpdated: string;
  shortDescription: string;
  introParagraph: string;
  coreHighlights: readonly PolicyCoreHighlight[];
  sections: readonly PolicySection[];
};

export const POLICY_CONTENT: Record<PolicySlug, PolicyData> = Object.fromEntries(
  (Object.keys(viLegal.pages) as PolicySlug[]).map((slug) => {
    const page = viLegal.pages[slug];
    return [
      slug,
      {
        slug,
        title: page.title,
        lastUpdated: page.lastUpdated,
        shortDescription: page.shortDescription,
        introParagraph: page.introParagraph,
        coreHighlights: page.coreHighlights,
        sections: page.sections,
      },
    ];
  }),
) as unknown as Record<PolicySlug, PolicyData>;

export async function getLocalizedPolicyData(
  slug: PolicySlug,
): Promise<PolicyData> {
  const t = await getTranslations("legal");
  const pages = t.raw("pages") as Record<PolicySlug, LocalizedLegalPage>;
  const page = pages[slug];
  return {
    slug,
    title: page.title,
    lastUpdated: page.lastUpdated,
    shortDescription: page.shortDescription,
    introParagraph: page.introParagraph,
    coreHighlights: page.coreHighlights,
    sections: page.sections,
  };
}

export async function getPolicyMetadata(slug: PolicySlug): Promise<Metadata> {
  const t = await getTranslations("legal");
  return {
    title: t(`pages.${slug}.metaTitle`),
    description: t(`pages.${slug}.metaDescription`),
  };
}
