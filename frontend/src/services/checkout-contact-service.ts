import { toast } from "sonner";
import { API_ENDPOINTS } from "../config/api-endpoints.ts";
import { pickLocaleText } from "../i18n/pure.ts";
import { authApiClientJson } from "./api-client.ts";
import { updateCurrentUserContactInfo } from "./account-service.ts";
import { ApiError } from "./api-error.ts";

export type ContactSnapshot = {
  userId: string;
  fullName: string;
  phoneNumber: string;
};

let isSavingContactInFlight = false;

const VIETNAMESE_PHONE_REGEX = /^(?:0|\+84)\d{9}$/;

export function isValidContactSnapshot(snapshot: unknown): snapshot is ContactSnapshot {
  if (!snapshot || typeof snapshot !== "object") return false;
  const s = snapshot as Record<string, unknown>;
  if (typeof s.userId !== "string" || !s.userId.trim()) return false;
  if (typeof s.fullName !== "string" || !s.fullName.trim() || s.fullName.trim().length > 100) return false;
  if (typeof s.phoneNumber !== "string" || !VIETNAMESE_PHONE_REGEX.test(s.phoneNumber.trim())) return false;
  return true;
}

export function isContactSavingInFlight(): boolean {
  return isSavingContactInFlight;
}

export function resetContactSavingLockForTests(): void {
  isSavingContactInFlight = false;
}

export async function executeSaveContact(
  snapshot: ContactSnapshot,
  options?: { isRetry?: boolean },
): Promise<boolean> {
  // 1. Validate snapshot
  if (!isValidContactSnapshot(snapshot)) {
    return false;
  }

  // 2. Clone snapshot so that values cannot mutate during async operations
  const safeSnapshot: ContactSnapshot = {
    userId: snapshot.userId.trim(),
    fullName: snapshot.fullName.trim(),
    phoneNumber: snapshot.phoneNumber.trim(),
  };

  // 3. Synchronous concurrency guard: set lock BEFORE any await
  if (isSavingContactInFlight) {
    return false;
  }
  isSavingContactInFlight = true;

  let verifyTimeoutId: NodeJS.Timeout | undefined;
  let patchTimeoutId: NodeJS.Timeout | undefined;

  try {
    // 4. For retry, verify active account with /me
    if (options?.isRetry) {
      const verifyController = new AbortController();
      verifyTimeoutId = setTimeout(() => verifyController.abort(), 5000);

      let activeId: string | null = null;
      try {
        const meData = await authApiClientJson<{ id?: string }>(
          API_ENDPOINTS.backend.currentUser.me,
          {
            cache: "no-store",
            signal: verifyController.signal,
          },
        );
        activeId = typeof meData?.id === "string" && meData.id.trim() ? meData.id.trim() : null;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          toast.error(
            pickLocaleText(
              "Vui lòng đăng nhập lại trước khi lưu thông tin liên hệ.",
              "Please sign in again before saving contact information.",
            ),
          );
          return false;
        }

        // Timeout, network error, 5xx, or abort
        toast.warning(
          pickLocaleText(
            "Chưa xác minh được tài khoản. Bạn có thể thử lại.",
            "Could not verify your account. You can try again.",
          ),
          {
            duration: 60000,
            action: {
              label: pickLocaleText("Thử lưu lại", "Retry save"),
              onClick: () => {
                void executeSaveContact(safeSnapshot, { isRetry: true });
              },
            },
          },
        );
        return false;
      } finally {
        if (verifyTimeoutId) {
          clearTimeout(verifyTimeoutId);
          verifyTimeoutId = undefined;
        }
      }

      // If missing/empty ID from response
      if (!activeId) {
        toast.warning(
          pickLocaleText(
            "Chưa xác minh được tài khoản. Bạn có thể thử lại.",
            "Could not verify your account. You can try again.",
          ),
          {
            duration: 60000,
            action: {
              label: pickLocaleText("Thử lưu lại", "Retry save"),
              onClick: () => {
                void executeSaveContact(safeSnapshot, { isRetry: true });
              },
            },
          },
        );
        return false;
      }

      // 5. Account changed: ID does not match snapshot
      if (activeId !== safeSnapshot.userId) {
        toast.error(
          pickLocaleText(
            "Tài khoản đã thay đổi. Không thể lưu liên hệ cho tài khoản trước.",
            "Account has changed. Cannot save contact info for the previous account.",
          ),
        );
        return false;
      }
    }

    // 6. PATCH profile with fullName, phoneNumber, and X-Expected-User-Id
    const patchController = new AbortController();
    patchTimeoutId = setTimeout(() => patchController.abort(), 10000);

    try {
      await updateCurrentUserContactInfo(
        {
          fullName: safeSnapshot.fullName,
          phoneNumber: safeSnapshot.phoneNumber,
        },
        safeSnapshot.userId,
        patchController.signal,
      );
    } catch (err) {
      const isSessionChanged =
        (err instanceof ApiError &&
          (err.status === 409 ||
            err.code === "Auth.Profile.SessionChanged" ||
            err.details?.code === "Auth.Profile.SessionChanged" ||
            err.details?.title === "Auth.Profile.SessionChanged")) ||
        (err instanceof Error && err.message.includes("SessionChanged"));

      if (isSessionChanged) {
        toast.error(
          pickLocaleText(
            "Tài khoản đã thay đổi. Không thể lưu liên hệ cho tài khoản trước.",
            "Account has changed. Cannot save contact info for the previous account.",
          ),
        );
        return false;
      }

      // Network error, timeout, 5xx
      toast.warning(
        pickLocaleText(
          "Chưa lưu được liên hệ. Bạn vẫn có thể tiếp tục thanh toán",
          "Could not save contact info. You can still proceed to checkout.",
        ),
        {
          duration: 60000,
          action: {
            label: pickLocaleText("Thử lưu lại", "Retry save"),
            onClick: () => {
              void executeSaveContact(safeSnapshot, { isRetry: true });
            },
          },
        },
      );
      return false;
    } finally {
      if (patchTimeoutId) {
        clearTimeout(patchTimeoutId);
        patchTimeoutId = undefined;
      }
    }

    // 7. Update client-side cached contact info only on success
    if (typeof window !== "undefined") {
      try {
        sessionStorage.setItem(
          `cached_user_contact_${safeSnapshot.userId}`,
          JSON.stringify({
            fullName: safeSnapshot.fullName,
            phoneNumber: safeSnapshot.phoneNumber,
            timestamp: Date.now(),
          }),
        );
      } catch {}
    }

    toast.success(
      pickLocaleText("Đã lưu thông tin liên hệ", "Contact information saved"),
    );
    return true;
  } finally {
    if (verifyTimeoutId) clearTimeout(verifyTimeoutId);
    if (patchTimeoutId) clearTimeout(patchTimeoutId);
    isSavingContactInFlight = false;
  }
}
