"use client";

import { useTranslations } from "next-intl";
import type { DataTableColumn } from "@/components/data-table";
import { DataTableImageCellSkeleton } from "@/components/data-table/data-table-skeleton";
import { AvatarWithSkeleton } from "@/components/ui/avatar-with-skeleton";
import { Badge } from "@/components/ui/badge";
import { ClickToCopy } from "@/components/ui/click-to-copy";
import {
  CATALOG_EQUIPMENT_TYPE_STATUS,
  type CatalogEquipmentTypeListItem,
  type CatalogEquipmentTypeStatus,
} from "@/types/catalog";

export function getEquipmentTypeColumns(
  t: (key: string) => string,
): DataTableColumn<CatalogEquipmentTypeListItem>[] {
  return [
    {
      cell: (equipmentType) => (
        <div className="flex min-w-0 items-center gap-3">
          <AvatarWithSkeleton
            alt={equipmentType.name}
            className="size-10 rounded border border-border"
            fallback={getEquipmentTypeInitials(equipmentType)}
            fallbackClassName="rounded bg-muted text-xs font-bold text-foreground"
            imageClassName="rounded object-contain"
            loading="lazy"
            src={equipmentType.thumbnailUrl}
          />
          <div className="min-w-0">
            <span className="block truncate font-semibold text-foreground">
              {equipmentType.name}
            </span>
            <ClickToCopy
              className="mt-0.5 font-mono text-xs font-medium text-muted-foreground"
              text={equipmentType.id}
            />
          </div>
        </div>
      ),
      header: t("catalog.equipmentTypes.columnEquipmentType"),
      id: "equipmentType",
      lines: 2,
      skeleton: <DataTableImageCellSkeleton textLines={2} />,
      minWidth: 300,
      width: 340,
    },
    {
      cell: (equipmentType) => (
        <ClickToCopy
          className="font-semibold text-foreground"
          text={equipmentType.code}
        />
      ),
      header: t("common.code"),
      id: "code",
      minWidth: 150,
      width: 170,
    },
    {
      cell: (equipmentType) => (
        <span className="line-clamp-2 text-sm font-medium leading-5 text-muted-foreground">
          {equipmentType.categories.map((category) => category.name).join(", ") ||
            "-"}
        </span>
      ),
      header: t("catalog.equipmentTypes.columnCategories"),
      id: "categories",
      minWidth: 240,
      width: 300,
    },
    {
      cell: (equipmentType) => (
        <EquipmentTypeStatusBadge status={equipmentType.status} />
      ),
      header: t("common.status"),
      id: "status",
      minWidth: 240,
      width: 240,
    },
    {
      cell: (equipmentType) => (
        <span className="block truncate font-medium text-muted-foreground">
          {equipmentType.currentSchemaVersion
            ? `v${equipmentType.currentSchemaVersion}`
            : "-"}
        </span>
      ),
      header: t("catalog.equipmentTypes.columnSchema"),
      id: "schema",
      minWidth: 120,
      width: 140,
    },
  ];
}

export function EquipmentTypeStatusBadge({
  status,
}: {
  status?: CatalogEquipmentTypeStatus;
}) {
  const t = useTranslations("admin");
  const variant =
    status === CATALOG_EQUIPMENT_TYPE_STATUS.Published
      ? "success"
      : status === CATALOG_EQUIPMENT_TYPE_STATUS.Disabled
        ? "destructive"
        : status === CATALOG_EQUIPMENT_TYPE_STATUS.Draft
          ? "warning"
          : "muted";

  const label =
    status === CATALOG_EQUIPMENT_TYPE_STATUS.Published
      ? t("catalog.equipmentTypes.statusPublished")
      : status === CATALOG_EQUIPMENT_TYPE_STATUS.Disabled
        ? t("catalog.equipmentTypes.statusDisabled")
        : status === CATALOG_EQUIPMENT_TYPE_STATUS.Draft
          ? t("catalog.equipmentTypes.statusDraft")
          : t("common.unknown");

  return <Badge variant={variant}>{label}</Badge>;
}

function getEquipmentTypeInitials(equipmentType: CatalogEquipmentTypeListItem) {
  const source = equipmentType.name || equipmentType.code || "ET";

  return source
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
