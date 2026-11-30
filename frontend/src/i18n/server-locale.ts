import { cookies } from "next/headers";

import { LOCALE_COOKIE_NAME, normalizeLocale, type AppLocale } from "./locales";

export async function getServerLocale(): Promise<AppLocale> {
  const cookieStore = await cookies();
  return normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);
}
