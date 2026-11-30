"use client";

import { useLocale, useTranslations } from "next-intl";

import { getIntlLocale } from "@/i18n/locales";
import type { RentalPriceEstimate } from "@/utils/rental-pricing";

function formatRate(
  amount: number | null | undefined,
  currency: string | null | undefined,
  intlLocale: "vi-VN" | "en-US",
) {
  if (amount == null || !Number.isFinite(amount)) return "—";
  if (currency) {
    try {
      return new Intl.NumberFormat(intlLocale, {
        style: "currency",
        currency,
        currencyDisplay: "code",
      }).format(amount);
    } catch {
      // Fallback for non-ISO API currency codes
    }
  }
  return `${new Intl.NumberFormat(intlLocale).format(amount)}${currency ? ` ${currency}` : ""}`;
}

export function ProductRentalPriceBreakdown({
  estimate,
  currency,
}: {
  estimate: RentalPriceEstimate | null;
  currency?: string | null;
}) {
  const t = useTranslations("products.detail.rentalPanel.units");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  return estimate?.lines.map((line) => (
    <div className="flex items-start justify-between gap-3" key={line.unit}>
      <dt className="text-muted-foreground">
        {t(line.unit, { count: line.count })}
        <span className="mt-1 block text-[10px]">
          {line.count} × {formatRate(line.rate, currency, intlLocale)}
        </span>
      </dt>
      <dd className="text-right font-medium">
        {formatRate(line.subtotal, currency, intlLocale)}
      </dd>
    </div>
  ));
}
