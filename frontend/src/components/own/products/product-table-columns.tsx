import type { DataTableColumn } from "@/components/data-table";
import { DataTableImageCellSkeleton } from "@/components/data-table/data-table-skeleton";
import { AvatarWithSkeleton } from "@/components/ui/avatar-with-skeleton";
import { Badge } from "@/components/ui/badge";
import {
  EQUIPMENT_LISTING_STATUS,
  type EquipmentListing,
} from "@/types/inventory";
import {
  getEquipmentListingStatusValue,
  getEquipmentListingStatusVariant,
} from "@/utils/inventory";

type OwnTranslator = (key: string) => string;

function formatListingRate(
  amount: number | null | undefined,
  currency: string | null | undefined,
  intlLocale: string,
): string {
  if (amount == null || !Number.isFinite(amount)) return "—";
  if (currency) {
    try {
      return new Intl.NumberFormat(intlLocale, {
        style: "currency",
        currency,
        currencyDisplay: "code",
      }).format(amount);
    } catch {
      // Preserve non-ISO currency codes.
    }
  }
  return `${new Intl.NumberFormat(intlLocale).format(amount)}${currency ? ` ${currency}` : ""}`;
}

function formatListingDate(
  value: string | null | undefined,
  intlLocale: string,
): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(intlLocale, {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

function getListingStatusText(
  status: EquipmentListing["status"],
  t: OwnTranslator,
): string {
  switch (getEquipmentListingStatusValue(status)) {
    case EQUIPMENT_LISTING_STATUS.Draft:
      return t("products.statuses.draft");
    case EQUIPMENT_LISTING_STATUS.Active:
      return t("products.statuses.active");
    case EQUIPMENT_LISTING_STATUS.Inactive:
      return t("products.statuses.inactive");
    default:
      return status ? String(status) : "—";
  }
}

export function createProductColumns(
  t: OwnTranslator,
  intlLocale: string,
): DataTableColumn<EquipmentListing>[] {
  const getListingName = (product: EquipmentListing) =>
    product.name?.trim() || product.model?.trim() || t("common.unnamedProduct");

  return [
    {
      cell: (product) => {
        const name = getListingName(product);
        return (
          <div className="flex w-full min-w-0 max-w-full items-center gap-3">
            <AvatarWithSkeleton
              alt={name}
              className="size-10 shrink-0 rounded border border-border"
              fallback={
                name
                  ?.trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((part) => part[0])
                  .join("")
                  .toUpperCase() || "SP"
              }
              fallbackClassName="rounded bg-muted text-xs font-bold text-foreground"
              imageClassName="rounded object-contain"
              loading="lazy"
              src={product.thumbnailUrl}
            />
            <div className="min-w-0 flex-1">
              <span
                className="block truncate font-semibold text-foreground"
                title={name}
              >
                {name}
              </span>
            </div>
          </div>
        );
      },
      header: t("products.columns.product"),
      truncate: true,
      id: "product",
      skeleton: <DataTableImageCellSkeleton />,
      minWidth: 260,
      width: 300,
    },
    {
      cell: (product) => (
        <span className="block truncate" title={product.model ?? undefined}>
          {product.model || "—"}
        </span>
      ),
      header: t("products.columns.model"),
      id: "model",
      width: 180,
    },
    {
      cell: (product) => (
        <Badge variant={getEquipmentListingStatusVariant(product.status)}>
          {getListingStatusText(product.status, t)}
        </Badge>
      ),
      header: t("products.columns.status"),
      minWidth: 240,
      id: "status",
      width: 240,
    },
    {
      cell: (product) => (
        <span className="font-semibold tabular-nums">
          {new Intl.NumberFormat(intlLocale).format(product.totalQuantity)}
        </span>
      ),
      header: t("products.columns.totalQuantity"),
      headerClassName: "whitespace-nowrap",
      className: "whitespace-nowrap",
      id: "totalQuantity",
      minWidth: 110,
      width: 110,
    },
    ...(
      [
        ["dailyRate", t("products.columns.dailyRate")],
        ["weeklyRate", t("products.columns.weeklyRate")],
        ["monthlyRate", t("products.columns.monthlyRate")],
      ] as const
    ).map(([key, label]): DataTableColumn<EquipmentListing> => ({
      cell: (product) => (
        <span className="whitespace-nowrap font-medium tabular-nums">
          {formatListingRate(
            product.rentalRate?.[key],
            product.rentalRate?.currency,
            intlLocale,
          )}
        </span>
      ),
      header: label,
      id: key,
      width: 170,
    })),
    {
      cell: (product) => (
        <span className="whitespace-nowrap font-medium text-muted-foreground">
          {formatListingDate(product.createdAt, intlLocale)}
        </span>
      ),
      header: t("products.columns.createdAt"),
      id: "createdAt",
      width: 170,
    },
    {
      cell: (product) => (
        <span className="whitespace-nowrap font-medium text-muted-foreground">
          {formatListingDate(product.updatedAt, intlLocale)}
        </span>
      ),
      header: t("products.columns.updatedAt"),
      id: "updatedAt",
      width: 170,
    },
  ];
}
