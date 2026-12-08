"use client";

import { useLocale, useTranslations } from "next-intl";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getIntlLocale } from "@/i18n/locales";
import type { EquipmentListingRentalRateResponse } from "@/types/inventory";
import {
  RENTAL_DAYS_PER_MONTH,
  RENTAL_DAYS_PER_WEEK,
} from "@/utils/rental-pricing";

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

export function ProductRentalRateTable({
  rentalRate,
}: {
  rentalRate: EquipmentListingRentalRateResponse | null;
}) {
  const t = useTranslations("products.detail.rateTable");
  const tCommon = useTranslations("products.common");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const rates = [
    { key: "daily", label: t("daily"), amount: rentalRate?.dailyRate },
    { key: "weekly", label: t("weekly"), amount: rentalRate?.weeklyRate },
    { key: "monthly", label: t("monthly"), amount: rentalRate?.monthlyRate },
  ];
  return (
    <div>
      <div className="overflow-hidden rounded border border-border">
        <Table aria-label={t("ariaLabel")}>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">{t("periodColumn")}</TableHead>
              <TableHead className="text-right" scope="col">
                {t("priceColumn")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rates.map(({ key, label, amount }) => (
              <TableRow key={key}>
                <TableHead
                  className="h-auto py-3 text-sm font-medium text-foreground"
                  scope="row"
                >
                  {label}
                </TableHead>
                <TableCell className="text-right font-semibold">
                  <span className="price-highlight">
                    {amount != null && Number.isFinite(amount) && amount >= 0
                      ? formatRate(amount, rentalRate?.currency, intlLocale)
                      : tCommon("contactPrice")}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="mt-3 text-xs leading-6 text-muted-foreground">
        {t("footnote", {
          daysPerMonth: RENTAL_DAYS_PER_MONTH,
          daysPerWeek: RENTAL_DAYS_PER_WEEK,
        })}
      </p>
    </div>
  );
}
