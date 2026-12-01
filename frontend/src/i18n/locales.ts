export const SUPPORTED_LOCALES = ["vi", "en"] as const;

export type AppLocale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: AppLocale = "vi";

export const LOCALE_COOKIE_NAME = "indurental_locale";

export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year

export const LOCALE_METADATA: Record<
  AppLocale,
  {
    code: AppLocale;
    shortLabel: string;
    nativeLabel: string;
    englishLabel: string;
    intlLocale: "vi-VN" | "en-US";
    acceptLanguage: string;
  }
> = {
  vi: {
    code: "vi",
    shortLabel: "VI",
    nativeLabel: "Tiếng Việt",
    englishLabel: "Vietnamese",
    intlLocale: "vi-VN",
    acceptLanguage: "vi-VN,vi;q=0.9,en;q=0.5",
  },
  en: {
    code: "en",
    shortLabel: "EN",
    nativeLabel: "English",
    englishLabel: "English",
    intlLocale: "en-US",
    acceptLanguage: "en-US,en;q=0.9,vi;q=0.5",
  },
};

export function isSupportedLocale(value: unknown): value is AppLocale {
  return (
    typeof value === "string" &&
    (SUPPORTED_LOCALES as readonly string[]).includes(value)
  );
}

export function normalizeLocale(value?: string | null): AppLocale {
  if (!value) {
    return DEFAULT_LOCALE;
  }

  const normalized = value.trim().toLowerCase().split(/[-_]/)[0];
  return isSupportedLocale(normalized) ? normalized : DEFAULT_LOCALE;
}

export function getIntlLocale(locale?: AppLocale | string | null): "vi-VN" | "en-US" {
  return LOCALE_METADATA[normalizeLocale(locale)].intlLocale;
}

export function getAcceptLanguageHeader(locale?: AppLocale | string | null): string {
  return LOCALE_METADATA[normalizeLocale(locale)].acceptLanguage;
}
