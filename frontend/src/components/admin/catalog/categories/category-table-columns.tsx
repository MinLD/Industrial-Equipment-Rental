"use client";

import { useTranslations } from "next-intl";
import type { DataTableColumn } from "@/components/data-table";
import { DataTableImageCellSkeleton } from "@/components/data-table/data-table-skeleton";
import { AvatarWithSkeleton } from "@/components/ui/avatar-with-skeleton";
import { Badge } from "@/components/ui/badge";
import { ClickToCopy } from "@/components/ui/click-to-copy";
import type { CatalogCategoryDetail } from "@/types/catalog";

export function getCategoryColumns(
  t: (key: string) => string,
): DataTableColumn<CatalogCategoryDetail>[] {
  return [
    {
      cell: (category) => (
        <div className="flex min-w-0 items-center gap-3">
          <AvatarWithSkeleton
            alt={category.name}
            className="size-10 rounded border border-border"
            fallback={getCategoryInitials(category)}
            fallbackClassName="rounded bg-muted text-xs font-bold text-foreground"
            imageClassName="rounded object-contain"
            loading="lazy"
            src={category.imageUrl}
          />
          <div className="min-w-0">
            <span className="block truncate font-semibold text-foreground">
              {category.name}
            </span>
            <ClickToCopy
              className="mt-0.5 font-mono text-xs font-medium text-muted-foreground"
              text={category.id}
            />
          </div>
        </div>
      ),
      header: t("catalog.categories.columnCategory"),
      id: "category",
      lines: 2,
      skeleton: <DataTableImageCellSkeleton textLines={2} />,
      minWidth: 280,
      width: 320,
    },
    {
      cell: (category) => (
        <ClickToCopy
          className="font-mono text-xs text-muted-foreground"
          text={category.slug}
        />
      ),
      header: t("common.slug"),
      truncate: true,
      id: "slug",
      minWidth: 180,
      width: 220,
    },
    {
      cell: (category) => (
        <span className="line-clamp-2 text-sm font-medium leading-5 text-muted-foreground">
          {category.description || "-"}
        </span>
      ),
      header: t("common.description"),
      id: "description",
      minWidth: 260,
      width: 360,
    },
    {
      cell: (category) => <CategoryStatusBadge isActive={category.isActive} />,
      header: t("common.status"),
      id: "status",
      minWidth: 240,
      width: 240,
    },
  ];
}

export function CategoryStatusBadge({ isActive }: { isActive: boolean }) {
  const t = useTranslations("admin");
  return (
    <Badge variant={isActive ? "success" : "destructive"}>
      {isActive ? t("common.active") : t("common.inactive")}
    </Badge>
  );
}

function getCategoryInitials(category: CatalogCategoryDetail) {
  const source = category.name || "DM";

  return source
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
