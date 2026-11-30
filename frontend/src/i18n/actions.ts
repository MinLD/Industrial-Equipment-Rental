"use server";

import { cookies } from "next/headers";

import {
  LOCALE_COOKIE_MAX_AGE,
  LOCALE_COOKIE_NAME,
  normalizeLocale,
  type AppLocale,
} from "./locales";

export async function setLocaleAction(locale: string): Promise<AppLocale> {
  const normalized = normalizeLocale(locale);
  const cookieStore = await cookies();

  cookieStore.set(LOCALE_COOKIE_NAME, normalized, {
    httpOnly: false,
    maxAge: LOCALE_COOKIE_MAX_AGE,
    path: "/",
    sameSite: "lax",
  });

  return normalized;
}
