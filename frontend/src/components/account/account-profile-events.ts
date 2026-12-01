export const ACCOUNT_PROFILE_UPDATED_EVENT = "indurental:account-profile-updated";

export type AccountProfileUpdatedEventDetail = {
  avatarUrl?: string;
  userId: string;
};
