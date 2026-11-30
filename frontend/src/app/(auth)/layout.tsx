import type { ReactNode } from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import styles from "./auth-layout.module.css";
import { BrandLogo } from "@/components/brand/brand-logo";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { ScopedIntlProvider } from "@/components/i18n/scoped-intl-provider";
import { AUTH_CLIENT_NAMESPACES } from "@/i18n/messages";

type AuthLayoutProps = Readonly<{
  children: ReactNode;
}>;

const AUTH_BACKGROUND_IMAGE = "/images/auth-preview-bg.avif";

export default async function AuthLayout({ children }: AuthLayoutProps) {
  const t = await getTranslations("auth.layout");

  return (
    <ScopedIntlProvider namespaces={AUTH_CLIENT_NAMESPACES}>
      <div className={styles.root}>
        <div
          aria-hidden="true"
          className={styles.backgroundImage}
          style={{ backgroundImage: `url(${AUTH_BACKGROUND_IMAGE})` }}
        />

        <header className={styles.header}>
          <Link aria-label={t("homeAriaLabel")} className={styles.brand} href="/">
            <BrandLogo />
          </Link>

          <LanguageSwitcher variant="default" />
        </header>

        <main className={styles.main}>
          <div className={styles.formPanel}>{children}</div>
        </main>

        <footer className={styles.copyright}>
          © 2026 DP UNITY. All rights reserved.
        </footer>
      </div>
    </ScopedIntlProvider>
  );
}
