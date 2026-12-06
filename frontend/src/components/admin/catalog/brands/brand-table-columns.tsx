"use client";

import { useTranslations } from "next-intl";
import type { DataTableColumn } from "@/components/data-table";
import { DataTableImageCellSkeleton } from "@/components/data-table/data-table-skeleton";
import { AvatarWithSkeleton } from "@/components/ui/avatar-with-skeleton";
import { Badge } from "@/components/ui/badge";
import { ClickToCopy } from "@/components/ui/click-to-copy";
import { formatAdminDateTime } from "@/components/admin/admin-format";
import type { CatalogBrand } from "@/types/catalog";

export function getBrandColumns(
  t: (key: string) => string,
  locale: string,
): DataTableColumn<CatalogBrand>[] {
  return [
    {
      cell: (brand) => (
        <div className="flex min-w-0 items-center gap-3">
          <AvatarWithSkeleton
            alt={brand.name}
            className="size-10 rounded border border-border"
            fallback={getBrandInitials(brand)}
            fallbackClassName="rounded bg-muted text-xs font-bold text-foreground"
            imageClassName="rounded object-contain"
            loading="lazy"
            src={brand.logoUrl}
          />
          <div className="min-w-0">
            <span className="block truncate font-semibold text-foreground">
              {brand.name}
            </span>
            <ClickToCopy
              className="mt-0.5 font-mono text-xs font-medium text-muted-foreground"
              text={brand.id}
            />
          </div>
        </div>
      ),
      header: t("catalog.brands.columnBrand"),
      id: "brand",
      lines: 2,
      skeleton: <DataTableImageCellSkeleton textLines={2} />,
      minWidth: 260,
      width: 300,
    },
    {
      cell: (brand) => (
        <ClickToCopy
          className="font-semibold text-foreground"
          text={brand.code}
        />
      ),
      header: t("common.code"),
      id: "code",
      minWidth: 140,
      width: 160,
    },
    {
      cell: (brand) => (
        <ClickToCopy
          className="font-mono text-xs text-muted-foreground"
          text={brand.slug}
        />
      ),
      header: t("common.slug"),
      truncate: true,
      id: "slug",
      minWidth: 180,
      width: 220,
    },
    {
      cell: (brand) => <BrandStatusBadge isActive={brand.isActive} />,
      header: t("common.status"),
      id: "status",
      minWidth: 240,
      width: 240,
    },
    {
      cell: (brand) => (
        <span className="block truncate font-medium text-muted-foreground">
          {formatAdminDateTime(brand.createdAt, locale, { fallback: "-" })}
        </span>
      ),
      header: t("common.createdAt"),
      id: "createdAt",
      minWidth: 170,
      width: 190,
    },
    {
      cell: (brand) => (
        <span className="block truncate font-medium text-muted-foreground">
          {formatAdminDateTime(brand.updatedAt, locale, { fallback: "-" })}
        </span>
      ),
      header: t("common.updatedAt"),
      id: "updatedAt",
      minWidth: 170,
      width: 190,
    },
  ];
}

export function BrandStatusBadge({ isActive }: { isActive: boolean }) {
  const t = useTranslations("admin");
  return (
    <Badge variant={isActive ? "success" : "destructive"}>
      {isActive ? t("common.active") : t("common.inactive")}
    </Badge>
  );
}

function getBrandInitials(brand: CatalogBrand) {
  const source = brand.name || brand.code || "BR";

  return source
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
