"use client";

import Link from "next/link";
import {
  AlertCircle,
  Building2,
  Landmark,
  LockKeyhole,
  MapPin,
  ShieldCheck,
  Truck,
  UserRound,
  Warehouse,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { AccountBankAccounts } from "@/components/account/account-bank-accounts";
import { AccountEditForm } from "@/components/account/account-edit-form";
import { AccountExternalLoginCard } from "@/components/account/account-external-login-card";
import type { AccountProfileInitialData } from "@/components/account/account-types";
import { OwnerOrganizationForm } from "@/components/own/account/owner-organization-form";
import { WarehouseManagement } from "@/components/own/warehouse/warehouse-management";
import { AvatarWithSkeleton } from "@/components/ui/avatar-with-skeleton";
import { Button } from "@/components/ui/button";
import { QueryProvider } from "@/providers/query-provider";
import {
  getOwnWarehouseAction,
  saveOwnWarehouseAction,
} from "@/services/actions/warehouse-actions";
import type { InitialRenterBankAccounts } from "@/services/renter-bank-account-server-service";
import type {
  AuthUser,
  ExternalLoginResponse,
} from "@/types/auth";
import type { OrganizationResponse } from "@/types/organization";
import type { ApiResult } from "@/services/api-error";
import type { Warehouse as WarehouseData, WarehouseDeliveryPolicy } from "@/lib/validations/warehouse";
import { getProfileCompletion } from "@/utils/profile-completion";
import { cn } from "@/utils/cn";
import { useActiveNavigation } from "@/hooks/use-active-navigation";

export type OwnerAccountSection =
  | "organization"
  | "warehouse"
  | "delivery-policy"
  | "bank-accounts"
  | "profile"
  | "security";
type OwnerAccountViewProps = {
  citizenId?: string | null;
  initialBankAccounts: InitialRenterBankAccounts;
  initialExternalLogins: ExternalLoginResponse[];
  initialOrganization: OrganizationResponse | null;
  initialProfile: AccountProfileInitialData;
  initialSection: OwnerAccountSection;
  initialWarehouse?: ApiResult<WarehouseData | null>;
  initialPolicyResult?: ApiResult<WarehouseDeliveryPolicy | null>;
  user: AuthUser;
};

type AvatarPreview = {
  mediaId: string;
  previewUrl: string;
};

export function OwnerAccountView({
  citizenId,
  initialBankAccounts,
  initialExternalLogins,
  initialOrganization,
  initialProfile,
  initialSection,
  initialWarehouse,
  initialPolicyResult,
  user,
}: OwnerAccountViewProps) {
  const t = useTranslations("own");
  const router = useRouter();
  const [avatarDraft, setAvatarDraft] = useState<AvatarPreview | null>(null);
  const [savedAvatarPreview, setSavedAvatarPreview] =
    useState<AvatarPreview | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const savedAvatarMediaId = initialProfile.avatarMediaId ?? "";

  if (avatarDraft && avatarDraft.mediaId === savedAvatarMediaId) {
    setSavedAvatarPreview(avatarDraft);
    setAvatarDraft(null);
  }
  const isAvatarDirty =
    avatarDraft !== null && avatarDraft.mediaId !== savedAvatarMediaId;
  const avatarMediaId = isAvatarDirty ? avatarDraft.mediaId : savedAvatarMediaId;
  const savedAvatarUrl =
    savedAvatarPreview?.mediaId === savedAvatarMediaId
      ? savedAvatarPreview.previewUrl
      : initialProfile.avatarUrl ?? "";
  const avatarPreviewUrl = avatarDraft?.previewUrl ?? savedAvatarUrl;

  function resetAvatar() {
    setAvatarDraft(null);
  }

  const sectionNavigationRef = useActiveNavigation(initialSection);

  const menu = [
    {
      section: "organization" as const,
      label: t("account.tabs.organization"),
      icon: Building2,
    },
    {
      section: "warehouse" as const,
      label: t("account.tabs.warehouse"),
      icon: Warehouse,
    },
    {
      section: "delivery-policy" as const,
      label: t("account.tabs.deliveryPolicy"),
      icon: Truck,
    },
    {
      section: "bank-accounts" as const,
      label: t("account.tabs.bankAccounts"),
      icon: Landmark,
    },
    {
      section: "profile" as const,
      label: t("account.tabs.profile"),
      icon: UserRound,
    },
    {
      section: "security" as const,
      label: t("account.tabs.security"),
      icon: LockKeyhole,
    },
  ];

  const orgDisplayName = initialOrganization?.name ?? user.fullName ?? t("account.defaultOwnerName");
  const orgLogoUrl = initialOrganization?.logoUrl ?? user.avatarUrl ?? undefined;

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
      {/* Sidebar Overview & Navigation */}
      <aside className="min-w-0 self-start rounded-lg border border-border bg-background p-4 shadow-sm sm:p-6 lg:sticky lg:top-6">
        <div className="flex items-center gap-3 lg:flex-col lg:gap-0 lg:text-center">
          <AvatarWithSkeleton
            alt={orgDisplayName}
            className="size-12 shrink-0 border-2 border-border/80 shadow-inner lg:size-20"
            fallback={orgDisplayName.slice(0, 2).toUpperCase()}
            fallbackClassName="text-lg font-bold bg-muted text-foreground"
            src={orgLogoUrl}
          />
          <div className="min-w-0 flex-1 lg:w-full lg:flex-none">
            <h2 className="line-clamp-2 w-full break-words text-base font-bold text-foreground lg:mt-4 lg:text-lg" title={orgDisplayName}>
              {orgDisplayName}
            </h2>
            {initialOrganization?.taxCode ? (
              <p className="mt-1 text-xs text-muted-foreground">
                {t("account.taxCodePrefix", { taxCode: initialOrganization.taxCode })}
              </p>
            ) : null}
            <p className="mt-2 text-xs font-semibold text-primary">
              {t("account.rolePartner")}
            </p>
          </div>
        </div>

        {/* Tab links */}
        <nav ref={sectionNavigationRef} aria-label={t("account.navAriaLabel")} className="mt-4 flex gap-1 overflow-x-auto border-t border-border pt-3 lg:mt-6 lg:block lg:space-y-1 lg:pt-4">
          {menu.map(({ section, label, icon: Icon }) => (
            <Link
              aria-current={initialSection === section ? "page" : undefined}
              className={cn(
                "flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded px-3 py-2.5 text-sm font-medium transition-colors hover:bg-hover-accent hover:text-hover-accent-foreground lg:gap-3 lg:whitespace-normal",
                initialSection === section ? "bg-hover-accent font-semibold text-hover-accent-foreground" : "text-foreground",
              )}
              href={section === "organization" ? "/own/account" : `/own/account?section=${section}`}
              key={section}
            >
              <Icon aria-hidden="true" size={18} />
              {label}
            </Link>
          ))}
        </nav>
      </aside>

      {/* Main Tab Content */}
      <div className="min-w-0">
        {initialSection === "organization" && (
          initialOrganization ? (
            <OwnerOrganizationForm
              citizenId={citizenId}
              organization={initialOrganization}
            />
          ) : (
            <div className="rounded-xl border border-dashed border-border bg-background p-8 text-center shadow-sm">
              <Building2 className="mx-auto size-12 text-muted-foreground/60" />
              <h2 className="mt-3 text-lg font-bold text-foreground">
                {t("account.emptyOrg.title")}
              </h2>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                {t("account.emptyOrg.description")}
              </p>
              <div className="mt-5">
                <Button asChild>
                  <Link href="/partner">{t("account.emptyOrg.cta")}</Link>
                </Button>
              </div>
            </div>
          )
        )}

        {(initialSection === "warehouse" || initialSection === "delivery-policy") && (
          <WarehouseManagement
            key={initialSection}
            embedded
            section={initialSection}
            fetchWarehouse={getOwnWarehouseAction}
            saveWarehouse={saveOwnWarehouseAction}
            initialWarehouse={initialWarehouse}
            initialPolicyResult={initialPolicyResult}
          />
        )}

        {initialSection === "bank-accounts" && (
          <QueryProvider>
            <AccountBankAccounts
              initialBankAccounts={initialBankAccounts.bankAccounts}
              initialError={initialBankAccounts.error}
              userId={user.id}
            />
          </QueryProvider>
        )}

        {initialSection === "profile" && (
          <AccountEditForm
            avatarMediaId={avatarMediaId}
            avatarPreviewUrl={avatarPreviewUrl}
            initialProfile={initialProfile}
            isAvatarDirty={isAvatarDirty}
            isAvatarUploading={isUploadingAvatar}
            isProfileComplete={getProfileCompletion(user).isComplete}
            onCancel={resetAvatar}
            onSavingChange={setIsSavingProfile}
            userId={user.id}
          />
        )}

        {initialSection === "security" && (
          <AccountExternalLoginCard initialExternalLogins={initialExternalLogins} />
        )}
      </div>
    </div>
  );
}
