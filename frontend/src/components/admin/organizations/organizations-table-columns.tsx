import type { DataTableColumn } from "@/components/data-table";
import { ClickToCopy } from "@/components/ui/click-to-copy";
import { OrganizationStatusBadge } from "@/components/organization/organization-status-badge";
import { AvatarWithSkeleton } from "@/components/ui/avatar-with-skeleton";
import { DataTableImageCellSkeleton } from "@/components/data-table/data-table-skeleton";
import { formatAdminOrgDate } from "@/components/admin/admin-format";
import type { AdminOrganizationSummary } from "@/types/admin-organizations";
import { getOrganizationInitials } from "@/utils/organization";

export function getOrganizationTypeLabelI18n(
  type: number | undefined,
  t: (key: string) => string,
): string {
  switch (type) {
    case 0:
      return t("organizations.types.platform");
    case 1:
      return t("organizations.types.supplier");
    case 2:
      return t("organizations.types.renter");
    default:
      return t("organizations.types.unknown");
  }
}

export function getOrganizationColumns(
  t: (key: string) => string,
  locale: string,
): DataTableColumn<AdminOrganizationSummary>[] {
  return [
    {
      id: "logo",
      header: t("organizations.columns.logo"),
      minWidth: 80,
      width: 80,
      skeleton: <DataTableImageCellSkeleton showText={false} shape="circle" />,
      cell: (organization) => (
        <AvatarWithSkeleton
          alt={organization.name ?? t("organizations.logoAlt")}
          className="size-10 rounded-full bg-muted"
          fallback={getOrganizationInitials(organization.name)}
          fallbackClassName="rounded-full text-xs font-bold"
          src={organization.logoUrl}
        />
      ),
    },
    {
      id: "name",
      header: t("organizations.columns.name"),
      minWidth: 260,
      width: 300,
      cell: (organization) => (
        <span
          className="block truncate font-semibold"
          title={organization.name ?? undefined}
        >
          {organization.name || t("organizations.unnamed")}
        </span>
      ),
    },
    {
      truncate: true,
      id: "slug",
      header: t("common.slug"),
      minWidth: 170,
      width: 190,
      cell: (organization) => (
        <ClickToCopy
          className="font-mono text-xs text-muted-foreground"
          text={organization.slug}
        />
      ),
    },
    {
      id: "type",
      header: t("organizations.columns.type"),
      minWidth: 130,
      width: 140,
      cell: (organization) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {getOrganizationTypeLabelI18n(organization.type, t)}
        </span>
      ),
    },
    {
      id: "status",
      header: t("organizations.columns.status"),
      minWidth: 240,
      width: 240,
      cell: (organization) => (
        <OrganizationStatusBadge status={organization.status} />
      ),
    },
    {
      id: "province",
      header: t("organizations.columns.province"),
      minWidth: 140,
      width: 150,
      cell: (organization) => (
        <span
          className="block truncate text-muted-foreground"
          title={organization.province ?? undefined}
        >
          {organization.province || "—"}
        </span>
      ),
    },
    {
      id: "createdAtUtc",
      header: t("organizations.columns.createdAt"),
      minWidth: 170,
      width: 180,
      cell: (organization) => (
        <span className="whitespace-nowrap font-medium text-muted-foreground">
          {formatAdminOrgDate(organization.createdAtUtc, locale)}
        </span>
      ),
    },
  ];
}
