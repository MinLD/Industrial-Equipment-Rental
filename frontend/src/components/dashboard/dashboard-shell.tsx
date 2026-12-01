"use client";

import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";

import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";
import { NotificationDropdown } from "@/components/notifications/notification-dropdown";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import type { AuthUser } from "@/types/auth";
import type { DashboardNavigationItem } from "@/types/dashboard-navigation";
import {
  getAuthUserDisplayName,
  getAuthUserRoleLabel,
} from "@/utils/auth-user";

type DashboardShellProps = {
  children: ReactNode;
  homeHref?: string;
  navigation: DashboardNavigationItem[];
  user: AuthUser | null;
};

export function DashboardShell({
  children,
  homeHref,
  navigation,
  user,
}: DashboardShellProps) {
  const locale = useLocale();
  const t = useTranslations("navigation.dashboard");
  const canNavigateHome = Boolean(
    homeHref !== "/admin" &&
      user?.roles?.some((r) => r.toLowerCase() === "customer"),
  );

  return (
    <SidebarProvider className="h-dvh min-h-0 overflow-hidden">
      <DashboardSidebar
        homeHref={homeHref}
        items={navigation}
        user={
          user
            ? {
                avatarUrl: user.avatarUrl,
                canNavigateHome,
                name: getAuthUserDisplayName(user, locale),
                roleLabel: getAuthUserRoleLabel(user, locale),
              }
            : null
        }
      />
      <SidebarInset className="h-dvh min-h-0 min-w-0 overflow-hidden bg-[#f5f7fb]">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between border-b border-border bg-background px-4 md:px-6">
          <div className="flex items-center gap-3">
            <SidebarTrigger className="-ml-2 text-muted-foreground" />
            <div className="hidden rounded border border-border px-3 py-1 text-xs font-semibold uppercase tracking-wider text-foreground md:block">
              {t("portalBadge")}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <NotificationDropdown isAuthenticated={Boolean(user)} iconClassName="size-4" />
          </div>
        </header>

        <main className="min-h-0 min-w-0 flex-1 overflow-hidden bg-background pb-[env(safe-area-inset-bottom)]">
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
