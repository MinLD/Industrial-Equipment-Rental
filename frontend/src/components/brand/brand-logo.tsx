"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";

import { BRAND_NAME } from "@/lib/brand";
import { cn } from "@/utils/cn";

type BrandLogoProps = {
  className?: string;
  caption?: boolean;
  compact?: boolean;
};

/** Shared wordmark used across storefront, auth, and dashboard. */
export function BrandLogo({
  className,
  caption = true,
  compact = false,
}: BrandLogoProps) {
  const t = useTranslations("navigation.brand");

  if (compact) {
    return (
      <Image
        aria-hidden="true"
        alt=""
        className={cn("size-8 shrink-0", className)}
        src="/icon.svg"
        width={32}
        height={32}
        unoptimized
      />
    );
  }

  return (
    <span className={cn("inline-flex min-w-0 max-w-full flex-col leading-none", className)}>
      <span aria-label={BRAND_NAME} className="text-lg font-extrabold tracking-tight text-foreground">
        Indu<span className="rounded-sm bg-primary px-0.5 text-primary-foreground">Rental</span>
      </span>
      {caption ? (
        <span className="mt-1 block max-w-full text-pretty text-[10px] leading-tight font-semibold uppercase tracking-wide text-muted-foreground">
          {t("tagline")}
        </span>
      ) : null}
    </span>
  );
}
