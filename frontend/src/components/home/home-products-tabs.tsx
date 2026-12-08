"use client";

import { Tabs } from "radix-ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { HOME_PRODUCTS_TABS } from "@/config/homepage";
import { HomeProductsFeed } from "./home-products-feed";

export function HomeProductsTabs({ children, userId }: { children: ReactNode; userId: string | null }) {
  const t = useTranslations("home.products");

  return (
    <Tabs.Root defaultValue="recommended">
      <Tabs.List
        aria-label={t("tabsAriaLabel")}
        className="sticky top-[var(--site-header-height,6rem)] z-20 mb-4 flex gap-4 overflow-x-auto bg-background sm:gap-6"
      >
        {HOME_PRODUCTS_TABS.map((tab) => (
          <Tabs.Trigger
            className="shrink-0 cursor-pointer whitespace-nowrap border-b-2 border-transparent px-2 py-3 text-sm font-bold uppercase tracking-wide text-muted-foreground outline-none hover:bg-hover-accent hover:text-hover-accent-foreground focus-visible:ring-2 focus-visible:ring-primary data-[state=active]:border-primary data-[state=active]:bg-hover-accent data-[state=active]:text-hover-accent-foreground sm:py-4 sm:text-base"
            key={tab.value}
            value={tab.value}
          >
            {t(`tabs.${tab.value}`)}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      <Tabs.Content className="outline-none focus-visible:ring-2 focus-visible:ring-primary" value="recommended">
        {children}
      </Tabs.Content>
      <Tabs.Content className="outline-none focus-visible:ring-2 focus-visible:ring-primary" value="created_desc">
        <HomeProductsFeed sort="created_desc" userId={userId} />
      </Tabs.Content>
    </Tabs.Root>
  );
}
