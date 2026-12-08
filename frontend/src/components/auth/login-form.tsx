"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LockKeyhole, Mail } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { PasswordField } from "@/components/forms/password-field";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useFirebaseGoogleLogin } from "@/hooks/use-firebase-google-login";
import { useGoogleLoginEnabled } from "@/providers/deployment-features";
import { loginSchema, type LoginFormValues } from "@/lib/validations/auth";
import { login } from "@/services/auth-service";
import { authPageHref, getSafeReturnTo, LOGIN_REQUIRED_TOAST_ID } from "@/utils/auth-redirect";

export function LoginForm({ returnTo = "/", loginRequired = false }: { returnTo?: string; loginRequired?: boolean }) {
  const t = useTranslations("auth.login");
  const googleLoginEnabled = useGoogleLoginEnabled();
  const router = useRouter();
  const destination = getSafeReturnTo(returnTo) ?? "/";
  const { handleFirebaseGoogleLogin, isSigningInWithGoogle } =
    useFirebaseGoogleLogin({ returnUrl: destination });

  useEffect(() => {
    if (loginRequired) {
      toast.info(t("loginRequiredInfo"), { id: LOGIN_REQUIRED_TOAST_ID });
    }
  }, [loginRequired, t]);

  const {
    control,
    formState: { errors, isSubmitting },
    handleSubmit,
    register,
  } = useForm<LoginFormValues>({
    defaultValues: {
      email: "",
      password: "",
      rememberMe: false,
    },
    resolver: zodResolver(loginSchema),
  });

  async function onSubmit(values: LoginFormValues) {
    try {
      await login(values);
      toast.dismiss(LOGIN_REQUIRED_TOAST_ID);
      toast.success(t("successToast"));
      router.replace(destination);
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("errorFallback"),
      );
    }
  }

  return (
    <form className="mt-5 space-y-3.5" onSubmit={handleSubmit(onSubmit)}>
      <TextField
        autoComplete="email"
        error={errors.email?.message}
        id="email"
        label={t("emailLabel")}
        leftIcon={<Mail size={16} />}
        placeholder={t("emailPlaceholder")}
        type="email"
        {...register("email")}
      />

      <PasswordField
        autoComplete="current-password"
        error={errors.password?.message}
        id="password"
        label={t("passwordLabel")}
        leftIcon={<LockKeyhole size={16} />}
        placeholder={t("passwordPlaceholder")}
        {...register("password")}
      />

      <div className="flex items-center justify-between gap-4">
        <Controller
          control={control}
          name="rememberMe"
          render={({ field }) => (
            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              <Checkbox
                checked={field.value}
                name={field.name}
                onBlur={field.onBlur}
                onCheckedChange={(checked) => field.onChange(checked === true)}
                ref={field.ref}
              />
              {t("rememberMe")}
            </label>
          )}
        />

        <Link
          className="text-xs font-semibold text-primary transition-opacity hover:opacity-80"
          href={authPageHref("/forgot-password", destination)}
        >
          {t("forgotPassword")}
        </Link>
      </div>

      <Button
        className="w-full uppercase"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting ? t("submitting") : t("submit")}
      </Button>

      <p className="text-center text-xs text-muted-foreground">
        {t("noAccount")}{" "}
        <Link
          className="font-semibold text-foreground transition-colors hover:text-primary"
          href={authPageHref("/register", destination)}
        >
          {t("registerNow")}
        </Link>
      </p>

      {googleLoginEnabled ? (
        <>
          <div className="flex items-center gap-4 text-xs uppercase text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            {t("or")}
            <span className="h-px flex-1 bg-border" />
          </div>

          <Button
            className="w-full cursor-pointer uppercase hover:bg-hover-accent"
            disabled={isSubmitting || isSigningInWithGoogle}
            onClick={() => {
              void handleFirebaseGoogleLogin();
            }}
            type="button"
            variant="secondary"
          >
            <Image
              alt=""
              aria-hidden="true"
              height={16}
              src="/icons/google-logo.5462b711.svg"
              width={16}
            />
            {isSigningInWithGoogle ? t("googleSigningIn") : t("googleButton")}
          </Button>
        </>
      ) : null}
    </form>
  );
}
