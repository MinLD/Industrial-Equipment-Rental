import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { Be_Vietnam_Pro } from "next/font/google";

import {
  ALL_CLIENT_NAMESPACES,
  BASE_CLIENT_NAMESPACES,
  pickMessages,
} from "@/i18n/messages";
import { ToastProvider } from "@/providers/toast-provider";
import { BRAND_NAME } from "@/lib/brand";
import { DeploymentFeatures } from "@/providers/deployment-features";
import { TopLoaderProvider } from "@/providers/top-loader-provider";

import "./globals.css";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-be-vietnam-pro",
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common.metadata");

  return {
    title: {
      default: t("titleDefault"),
      template: t("titleTemplate"),
    },
    description: t("description"),
    applicationName: BRAND_NAME,
    openGraph: {
      title: t("titleDefault"),
      description: t("description"),
      siteName: BRAND_NAME,
      type: "website",
    },
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [locale, messages] = await Promise.all([getLocale(), getMessages()]);
  const rootNamespaces =
    process.env.E2E_TEST_HARNESS === "true"
      ? ALL_CLIENT_NAMESPACES
      : BASE_CLIENT_NAMESPACES;

  // Browser extensions can add attributes to the root element before hydration.
  return (
    <html lang={locale} className={beVietnamPro.variable} suppressHydrationWarning>
      <body>
        <NextIntlClientProvider
          locale={locale}
          messages={pickMessages(
            messages as Record<string, unknown>,
            rootNamespaces,
          )}
          timeZone="Asia/Ho_Chi_Minh"
        >
          <TopLoaderProvider />
          <ToastProvider />
          <DeploymentFeatures googleLogin={process.env.FIREBASE_ENABLED?.toLowerCase() !== "false"}>
            {children}
          </DeploymentFeatures>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
