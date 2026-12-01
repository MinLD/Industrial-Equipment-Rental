"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";

import type { AccountProfileInitialData } from "@/components/account/account-types";
import {
  displayProfileValue,
  getUserInitials,
} from "@/components/account/account-utils";
import { MediaAvatarUpload } from "@/components/media/media-avatar-upload";
import type { AuthUser } from "@/types/auth";
import {
  getAuthUserDisplayName,
  getAuthUserRoleLabel,
} from "@/utils/auth-user";

type AccountProfileSummaryProps = {
  avatarPreviewUrl?: string;
  children?: ReactNode;
  disabled?: boolean;
  initialProfile: AccountProfileInitialData;
  onAvatarChange?: (mediaId: string, previewUrl: string) => void;
  onAvatarButtonClick?: () => void;
  onAvatarUploadingChange?: (isUploading: boolean) => void;
  user: AuthUser;
};

export function AccountProfileSummary({
  avatarPreviewUrl,
  children,
  disabled,
  initialProfile,
  onAvatarChange,
  onAvatarButtonClick,
  onAvatarUploadingChange,
  user,
}: AccountProfileSummaryProps) {
  const t = useTranslations("account");
  const locale = useLocale();
  const visibleAvatarUrl = avatarPreviewUrl ?? initialProfile.avatarUrl;
  const displayName = getAuthUserDisplayName(user, locale);
  const roleLabel = getAuthUserRoleLabel(user, locale);

  return (
    <aside className="min-w-0 self-start rounded-lg border border-border bg-background p-4 shadow-sm sm:p-6 lg:sticky lg:top-6">
      <div className="flex items-center gap-3 lg:flex-col lg:gap-0 lg:text-center">
        <MediaAvatarUpload
          className="shrink-0"
          avatarButtonLabel={
            onAvatarButtonClick
              ? t("sidebar.goToProfileToUpdatePhoto")
              : t("sidebar.updatePhoto")
          }
          disabled={disabled}
          fallbackText={getUserInitials(displayName)}
          onChange={(mediaId, upload) => {
            if (typeof mediaId === "string" && !Array.isArray(upload)) {
              onAvatarChange?.(mediaId, upload.previewUrl);
            }
          }}
          onAvatarButtonClick={onAvatarButtonClick}
          onUploadingChange={onAvatarUploadingChange}
          previewUrl={visibleAvatarUrl}
          size="lg"
        />

        <div className="min-w-0 flex-1 lg:w-full lg:flex-none">
          <h2
            className="line-clamp-2 w-full break-words text-base font-bold text-foreground lg:mt-4 lg:text-lg"
            title={displayName}
          >
            {displayProfileValue(displayName, locale)}
          </h2>
          <p className="mt-1 max-w-full truncate text-xs text-muted-foreground">
            {displayProfileValue(user.email, locale)}
          </p>
          <p className="mt-2 text-xs font-semibold text-primary">
            {displayProfileValue(roleLabel, locale)}
          </p>
        </div>
      </div>
      {children}
    </aside>
  );
}
