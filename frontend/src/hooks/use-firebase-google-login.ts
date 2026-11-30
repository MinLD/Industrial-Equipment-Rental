"use client";

import { FirebaseError } from "firebase/app";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { pickLocaleText } from "@/i18n/pure";
import { loginWithFirebaseIdToken } from "@/services/auth-service";
import { signInWithFirebaseGoogle } from "@/services/firebase-google-auth-service";
import { getSafeReturnTo, LOGIN_REQUIRED_TOAST_ID } from "@/utils/auth-redirect";

type FirebaseGoogleLoginOptions = {
  returnUrl?: string;
};

export function useFirebaseGoogleLogin({
  returnUrl = "/",
}: FirebaseGoogleLoginOptions = {}) {
  const t = useTranslations("auth.google");
  const locale = useLocale();
  const router = useRouter();
  const [isSigningInWithGoogle, setIsSigningInWithGoogle] = useState(false);

  async function handleFirebaseGoogleLogin() {
    setIsSigningInWithGoogle(true);

    try {
      const firebaseLogin = await signInWithFirebaseGoogle();

      await loginWithFirebaseIdToken({
        idToken: firebaseLogin.idToken,
      });

      toast.dismiss(LOGIN_REQUIRED_TOAST_ID);
      toast.success(t("successToast"));
      router.replace(getSafeReturnTo(returnUrl) ?? "/");
      router.refresh();
    } catch (error) {
      const message = getFirebaseGoogleLoginErrorMessage(error, locale);

      if (message) {
        toast.error(message);
      }
    } finally {
      setIsSigningInWithGoogle(false);
    }
  }

  return {
    handleFirebaseGoogleLogin,
    isSigningInWithGoogle,
  };
}

export function getFirebaseGoogleLoginErrorMessage(
  error: unknown,
  locale?: string,
) {
  if (error instanceof FirebaseError) {
    if (
      error.code === "auth/popup-closed-by-user" ||
      error.code === "auth/cancelled-popup-request"
    ) {
      return null;
    }

    if (error.code === "auth/popup-blocked") {
      return pickLocaleText(
        "Trình duyệt đã chặn popup Google. Vui lòng cho phép popup và thử lại.",
        "Your browser blocked the Google sign-in popup. Please allow popups and try again.",
        locale,
      );
    }
  }

  return error instanceof Error
    ? error.message
    : pickLocaleText(
        "Không thể đăng nhập Google. Vui lòng thử lại.",
        "Unable to sign in with Google. Please try again.",
        locale,
      );
}
