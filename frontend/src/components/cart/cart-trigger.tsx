"use client";

import Link from "next/link";
import { ShoppingCart, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCart } from "@/providers/cart-provider";
import { ProductImage } from "@/components/products/product-image";
import { getIntlLocale } from "@/i18n/locales";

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

export function CartTrigger() {
  const t = useTranslations("cart.trigger");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const { items, loading, busy, removeItem } = useCart();
  return (
    <div className="group relative">
      <Link
        aria-label={t("ariaLabel", { count: items.length })}
        className="relative inline-flex size-11 items-center justify-center rounded border border-border text-foreground transition-colors hover:border-primary hover:text-primary md:size-9"
        href="/cart"
      >
        <ShoppingCart size={20} aria-hidden="true" />
        {items.length > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-1.5 -top-1.5 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] leading-4 text-primary-foreground"
          >
            {items.length > 99 ? "99+" : items.length}
          </span>
        )}
      </Link>
      <div className="invisible absolute right-0 top-full z-50 hidden w-80 pt-2 opacity-0 transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 sm:block">
        <div className="rounded-lg border border-border bg-background p-4 shadow-xl">
          <p className="mb-3 font-semibold">{t("heading")}</p>
          {loading ? (
            <p className="text-sm text-muted-foreground">{t("loading")}</p>
          ) : items.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t("empty")}
            </p>
          ) : (
            <div className="max-h-80 divide-y divide-border/60 overflow-y-auto">
              {items.slice(0, 5).map((item) => (
                <div key={item.cartItemId} className="flex gap-3 py-3">
                  <Link
                    href={`/products/${item.equipmentListingId}`}
                    className="relative size-14 shrink-0 overflow-hidden rounded bg-muted"
                  >
                    <ProductImage
                      compact
                      name={item.name}
                      role="thumbnail"
                      src={item.thumbnailUrl}
                      sizes="56px"
                    />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/products/${item.equipmentListingId}`}
                      className="line-clamp-2 text-xs font-medium hover:text-primary"
                    >
                      {item.name}
                    </Link>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t("itemMeta", {
                        quantity: item.quantity,
                        start: item.expectedStartDate,
                        end: item.expectedEndDate,
                      })}
                    </p>
                    <p className="text-xs font-semibold">
                      <span className="price-highlight">
                        {formatRate(
                          item.estimatedRentalAmount,
                          item.currency,
                          intlLocale,
                        )}
                      </span>
                    </p>
                  </div>
                  <button
                    aria-label={t("removeAria", { name: item.name })}
                    className="self-start text-muted-foreground hover:text-error"
                    disabled={busy}
                    onClick={() => void removeItem(item.cartItemId)}
                    type="button"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
              {items.length > 5 && (
                <p className="py-2 text-center text-xs text-muted-foreground">
                  {t("moreItems", { count: items.length - 5 })}
                </p>
              )}
            </div>
          )}
          <Link
            href="/cart"
            className="mt-3 flex h-9 items-center justify-center rounded bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
          >
            {t("viewCart")}
          </Link>
        </div>
      </div>
    </div>
  );
}
