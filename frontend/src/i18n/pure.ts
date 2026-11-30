import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE_MAX_AGE,
  LOCALE_COOKIE_NAME,
  normalizeLocale,
  type AppLocale,
} from "./locales.ts";

export function getLocaleFromCookieHeader(
  cookieHeader?: string | null,
): AppLocale {
  if (!cookieHeader) {
    return DEFAULT_LOCALE;
  }

  const cookies = cookieHeader.split(";");
  for (const part of cookies) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    const name = trimmed.slice(0, eqIndex).trim();
    if (name === LOCALE_COOKIE_NAME) {
      const rawValue = trimmed.slice(eqIndex + 1).trim();
      try {
        return normalizeLocale(decodeURIComponent(rawValue));
      } catch {
        return normalizeLocale(rawValue);
      }
    }
  }

  return DEFAULT_LOCALE;
}

export function getClientLocale(): AppLocale {
  if (typeof document === "undefined") {
    return DEFAULT_LOCALE;
  }

  return getLocaleFromCookieHeader(document.cookie);
}

export function setClientLocaleCookie(locale: AppLocale): void {
  if (typeof document === "undefined") {
    return;
  }

  document.cookie = `${LOCALE_COOKIE_NAME}=${encodeURIComponent(locale)}; Path=/; Max-Age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax`;
}

export function resolveRuntimeLocale(locale?: AppLocale | string | null): AppLocale {
  if (locale) {
    return normalizeLocale(locale);
  }
  return getClientLocale();
}

export function pickLocaleText(
  vi: string,
  en: string,
  locale?: AppLocale | string | null,
): string {
  return resolveRuntimeLocale(locale) === "en" ? en : vi;
}

export function interpolateText(
  template: string,
  values?: Record<string, string | number>,
): string {
  if (!values) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key)
      ? String(values[key])
      : match,
  );
}
