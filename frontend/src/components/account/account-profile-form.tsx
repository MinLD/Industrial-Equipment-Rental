"use client";

import Link from "next/link";
import { Landmark, LockKeyhole, MapPin, Star, UserRound } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { AccountAddressBook } from "@/components/account/account-address-book";
import { AccountBankAccounts } from "@/components/account/account-bank-accounts";
import { AccountEditForm } from "@/components/account/account-edit-form";
import { AccountExternalLoginCard } from "@/components/account/account-external-login-card";
import { AccountProfileSummary } from "@/components/account/account-profile-summary";
import { AccountReviewsSection } from "@/components/account/account-reviews-section";
import { QueryProvider } from "@/providers/query-provider";
import type { InitialRenterAddresses } from "@/services/renter-address-server-service";
import type { InitialRenterBankAccounts } from "@/services/renter-bank-account-server-service";
import type { InitialAccountReviewsData } from "@/services/review-server-service";
import type { AccountProfileInitialData } from "@/components/account/account-types";
import type {
  AuthUser,
  ExternalLoginResponse,
} from "@/types/auth";
import { getProfileCompletion } from "@/utils/profile-completion";
import { withReturnTo } from "@/utils/return-to";
import { cn } from "@/utils/cn";
import { useActiveNavigation } from "@/hooks/use-active-navigation";

export type { AccountProfileInitialData } from "@/components/account/account-types";
export type AccountSection =
  | "profile"
  | "security"
  | "addresses"
  | "bank-accounts"
  | "reviews";

type AccountProfileFormProps = {
  initialAddresses: InitialRenterAddresses;
  initialBankAccounts: InitialRenterBankAccounts;
  initialExternalLogins: ExternalLoginResponse[];
  initialProfile: AccountProfileInitialData;
  initialReviews?: InitialAccountReviewsData | null;
  initialSection: AccountSection;
  returnTo?: string;
  user: AuthUser;
};

type AvatarPreview = {
  mediaId: string;
  previewUrl: string;
};

export function AccountProfileForm({
  initialAddresses,
  initialBankAccounts,
  initialExternalLogins,
  initialProfile,
  initialReviews,
  initialSection,
  returnTo,
  user,
}: AccountProfileFormProps) {
  const t = useTranslations("account");
  const locale = useLocale();
  const router = useRouter();
  const [avatarDraft, setAvatarDraft] = useState<AvatarPreview | null>(null);
  const [savedAvatarPreview, setSavedAvatarPreview] =
    useState<AvatarPreview | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const savedAvatarMediaId = initialProfile.avatarMediaId ?? "";

  // A matching saved ID acknowledges the upload without discarding its image.
  // The profile URL may be unavailable even though the upload preview works.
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
    { section: "profile", label: t("sidebar.menu.profile"), icon: UserRound },
    { section: "security", label: t("sidebar.menu.security"), icon: LockKeyhole },
    { section: "addresses", label: t("sidebar.menu.addresses"), icon: MapPin },
    {
      section: "bank-accounts",
      label: t("sidebar.menu.bankAccounts"),
      icon: Landmark,
    },
    { section: "reviews", label: t("sidebar.menu.reviews"), icon: Star },
  ] as const;

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
      <AccountProfileSummary
        avatarPreviewUrl={avatarPreviewUrl}
        disabled={isSavingProfile}
        initialProfile={initialProfile}
        onAvatarChange={(mediaId, previewUrl) => {
          setAvatarDraft({ mediaId, previewUrl });
        }}
        onAvatarUploadingChange={setIsUploadingAvatar}
        onAvatarButtonClick={initialSection === "profile" ? undefined : () => router.push(withReturnTo("/account", returnTo))}
        user={user}
      >
        <nav
          ref={sectionNavigationRef}
          aria-label={t("sidebar.navAriaLabel")}
          className="mt-4 flex gap-1 overflow-x-auto border-t border-border pt-3 lg:mt-6 lg:block lg:space-y-1 lg:pt-4"
        >
          {menu.map(({ section, label, icon: Icon }) => (
            <Link
              aria-current={initialSection === section ? "page" : undefined}
              className={cn(
                "flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded px-3 py-2.5 text-sm font-medium transition-colors hover:bg-hover-accent hover:text-hover-accent-foreground lg:gap-3 lg:whitespace-normal",
                initialSection === section ? "bg-hover-accent font-semibold text-hover-accent-foreground" : "text-foreground",
              )}
              href={withReturnTo(section === "profile" ? "/account" : `/account?section=${section}`, returnTo)}
              key={section}
            >
              <Icon aria-hidden="true" size={18} />
              {label}
            </Link>
          ))}
        </nav>
      </AccountProfileSummary>

      <div className="min-w-0">
        {initialSection === "profile" && (
          <AccountEditForm
            key={returnTo ?? "account"}
            avatarMediaId={avatarMediaId}
            avatarPreviewUrl={avatarPreviewUrl}
            initialProfile={initialProfile}
            isAvatarDirty={isAvatarDirty}
            isAvatarUploading={isUploadingAvatar}
            isProfileComplete={getProfileCompletion(user, locale).isComplete}
            onCancel={resetAvatar}
            onSavingChange={setIsSavingProfile}
            returnTo={returnTo}
            userId={user.id}
          />
        )}
        {initialSection === "security" && <AccountExternalLoginCard initialExternalLogins={initialExternalLogins} />}
        {initialSection === "addresses" && (
          <QueryProvider>
            <AccountAddressBook
              initialAddresses={initialAddresses.addresses}
              initialError={initialAddresses.error}
              userId={user.id}
            />
          </QueryProvider>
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
        {initialSection === "reviews" && (
          <AccountReviewsSection initialData={initialReviews} />
        )}
      </div>
    </div>
  );
}
