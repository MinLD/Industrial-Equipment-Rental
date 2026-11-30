"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Container } from "@/components/layout/container";
import { HomeLink } from "@/components/layout/home-link";
import { MAIN_NAVIGATION, isMainNavigationActive } from "@/config/navigation";

const MAIN_NAV_LABEL_KEYS: Record<string, "home" | "orderLookup" | "support"> = {
  "/": "home",
  "/orders/lookup": "orderLookup",
  "/support": "support",
};

export function Navigation({ catalogMenu }: { catalogMenu: ReactNode }) {
  const t = useTranslations("navigation.main");
  const pathname = usePathname();
  return (
    <nav
      aria-label={t("ariaLabel")}
      className="hidden bg-navy text-navy-foreground md:block"
    >
      <Container className="flex h-10 items-stretch">
        {catalogMenu}

        <div aria-hidden="true" className="w-10 shrink-0 lg:w-14" />

        <ul className="flex min-w-0 items-stretch">
          {MAIN_NAVIGATION.map((item) => {
            const labelKey = MAIN_NAV_LABEL_KEYS[item.href];
            const label = labelKey ? t(labelKey) : item.label;
            const isActive = isMainNavigationActive(pathname, item.href);
            const linkProps = {
              "aria-current": isActive ? "page" as const : undefined,
              className: `flex h-full items-center gap-2 whitespace-nowrap px-2 text-xs font-semibold transition-colors hover:bg-surface/10 lg:px-5 lg:text-sm ${
                isActive ? "bg-surface/10" : ""
              }`,
            };
            return (
              <li key={item.href}>
                {item.href === "/" ? (
                  <HomeLink {...linkProps}>
                    <svg
                      aria-hidden="true"
                      className="size-4 shrink-0"
                      fill="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-8.5Z" />
                    </svg>
                    {label}
                  </HomeLink>
                ) : (
                  <Link {...linkProps} href={item.href}>
                    {label}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </Container>
    </nav>
  );
}
