import type { AppLocale } from "@/i18n/locales";

// Messages are intentionally not strictly typed: many keys are built
// dynamically from backend enums (statuses, categories...). Key parity
// between vi/en is enforced by scripts/check-i18n.mjs instead.
declare module "next-intl" {
  interface AppConfig {
    Locale: AppLocale;
  }
}
