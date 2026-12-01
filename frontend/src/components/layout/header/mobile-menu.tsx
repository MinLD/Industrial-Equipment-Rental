"use client";

import Link from "next/link";
import { Menu } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { MAIN_NAVIGATION, isMainNavigationActive } from "@/config/navigation";
import { HomeLink } from "@/components/layout/home-link";
import { BrandLogo } from "@/components/brand/brand-logo";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { logout } from "@/services/auth-service";
import type { AuthUser } from "@/types/auth";

const MAIN_NAV_LABEL_KEYS: Record<string, "home" | "orderLookup" | "support"> = {
  "/": "home",
  "/orders/lookup": "orderLookup",
  "/support": "support",
};

type MobileMenuProps = Readonly<{ user?: AuthUser | null }>;

export function MobileMenu({ user }: MobileMenuProps) {
  const tBrand = useTranslations("navigation.brand");
  const tMain = useTranslations("navigation.main");
  const tAuth = useTranslations("navigation.auth");
  const tUser = useTranslations("navigation.userMenu");
  const tMobile = useTranslations("navigation.mobileMenu");
  const router = useRouter();
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const isOwner = user?.roles?.some((role) => ["own", "owner", "supplier", "sup"].includes(role.toLowerCase()));

  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const closeWhenHidden = () => { if (media.matches) setIsOpen(false); };
    media.addEventListener("change", closeWhenHidden);
    return () => media.removeEventListener("change", closeWhenHidden);
  }, []);

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await logout();
      toast.success(tAuth("logoutSuccess"));
      setIsOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tAuth("logoutError"));
    } finally {
      setIsLoggingOut(false);
    }
  }

  const linkClassName = "flex min-h-11 items-center rounded px-3 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-hover-accent hover:text-hover-accent-foreground";

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger asChild>
        <button
          aria-label={tMobile("open")}
          className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded border border-border text-foreground transition-colors hover:border-primary hover:text-primary md:hidden"
          type="button"
        >
          <Menu size={20} />
        </button>
      </SheetTrigger>
      <SheetContent aria-label={tMobile("dialogAriaLabel")} side="left" className="w-80 max-w-[calc(100vw-2rem)] gap-0 overflow-hidden pb-[env(safe-area-inset-bottom)]">
        <SheetHeader className="shrink-0 border-b border-border pr-14">
          <SheetTitle asChild>
            <HomeLink aria-label={tBrand("homeAriaLabel")} onClick={() => setIsOpen(false)}>
              <BrandLogo />
            </HomeLink>
          </SheetTitle>
          <SheetDescription className="sr-only">{tMobile("dialogAriaLabel")}</SheetDescription>
        </SheetHeader>
        <nav aria-label={tMobile("navAriaLabel")} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
          <ul className="space-y-1">
            {MAIN_NAVIGATION.map((item) => {
              const labelKey = MAIN_NAV_LABEL_KEYS[item.href];
              const label = labelKey ? tMain(labelKey) : item.label;
              const isActive = isMainNavigationActive(pathname, item.href);
              const linkProps = {
                "aria-current": isActive ? "page" as const : undefined,
                className: `${linkClassName} ${isActive ? "bg-hover-accent font-bold text-hover-accent-foreground" : ""}`,
                onClick: () => setIsOpen(false),
              };
              return <li key={item.href}>{item.href === "/" ? (
                <HomeLink {...linkProps}>{label}</HomeLink>
              ) : <Link {...linkProps} href={item.href}>{label}</Link>}</li>;
            })}
            {user ? [
              { href: "/account", label: tUser("myAccount") },
              { href: "/orders", label: tUser("myOrders") },
              { href: isOwner ? "/own" : "/partner", label: tUser(isOwner ? "manageOrganization" : "registerOrganization") },
            ].map(({ href, label }) => (
              <li key={href}>
                <Link className={linkClassName} href={href} onClick={() => setIsOpen(false)}>{label}</Link>
              </li>
            )) : null}
          </ul>
        </nav>
        <div className="shrink-0 space-y-3 border-t border-border p-4">
          {user ? (
            <button
              className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-70"
              disabled={isLoggingOut}
              onClick={handleLogout}
              type="button"
            >
              {isLoggingOut ? tAuth("loggingOut") : tAuth("logout")}
            </button>
          ) : (
            <Link className="inline-flex min-h-11 w-full items-center justify-center rounded bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover" href="/login" onClick={() => setIsOpen(false)}>
              {tAuth("loginOrRegister")}
            </Link>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
