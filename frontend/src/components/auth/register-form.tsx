"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LockKeyhole, Mail, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { PasswordField } from "@/components/forms/password-field";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FULL_NAME_MAX_LENGTH } from "@/config/profile";
import { useFirebaseGoogleLogin } from "@/hooks/use-firebase-google-login";
import { useGoogleLoginEnabled } from "@/providers/deployment-features";
import {
  registerSchema,
  type RegisterFormValues,
} from "@/lib/validations/auth";
import { register as registerAccount } from "@/services/auth-service";
import { authPageHref, getSafeReturnTo } from "@/utils/auth-redirect";

export function RegisterForm({ returnTo = "/" }: { returnTo?: string }) {
  const t = useTranslations("auth.register");
  const googleLoginEnabled = useGoogleLoginEnabled();
  const router = useRouter();
  const destination = getSafeReturnTo(returnTo) ?? "/";
  const loginHref = authPageHref("/login", destination);
  const { handleFirebaseGoogleLogin, isSigningInWithGoogle } =
    useFirebaseGoogleLogin({ returnUrl: destination });

  const {
    control,
    formState: { errors, isSubmitting },
    handleSubmit,
    register,
  } = useForm<RegisterFormValues>({
    defaultValues: {
      acceptTerms: false,
      accountType: "customer",
      confirmPassword: "",
      email: "",
      name: "",
      password: "",
    },
    resolver: zodResolver(registerSchema),
  });

  async function onSubmit(values: RegisterFormValues) {
    try {
      await registerAccount(values);
      toast.success(t("successToast"));
      router.replace(loginHref);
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
    <form className="mt-5 space-y-4" onSubmit={handleSubmit(onSubmit)}>
      {errors.accountType?.message ? (
        <p className="text-xs font-medium text-error">
          {errors.accountType.message}
        </p>
      ) : null}

      <TextField
        autoComplete="name"
        error={errors.name?.message}
        id="name"
        label={t("nameLabel")}
        leftIcon={<UserRound size={16} />}
        maxLength={FULL_NAME_MAX_LENGTH}
        placeholder={t("namePlaceholder")}
        {...register("name")}
      />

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
        autoComplete="new-password"
        error={errors.password?.message}
        id="password"
        label={t("passwordLabel")}
        leftIcon={<LockKeyhole size={16} />}
        placeholder={t("passwordPlaceholder")}
        {...register("password")}
      />

      <PasswordField
        autoComplete="new-password"
        error={errors.confirmPassword?.message}
        id="confirmPassword"
        label={t("confirmPasswordLabel")}
        leftIcon={<LockKeyhole size={16} />}
        placeholder={t("confirmPasswordPlaceholder")}
        {...register("confirmPassword")}
      />

      <Controller
        control={control}
        name="acceptTerms"
        render={({ field }) => (
          <div className="space-y-1">
            <label className="flex cursor-pointer items-start gap-2 text-xs leading-5 text-muted-foreground">
              <Checkbox
                checked={field.value}
                className="mt-0.5"
                name={field.name}
                onBlur={field.onBlur}
                onCheckedChange={(checked) => field.onChange(checked === true)}
                ref={field.ref}
              />
              <span>
                {t("agreePrefix")}{" "}
                <Link
                  className="font-semibold text-primary transition-opacity hover:opacity-80"
                  href="/terms"
                >
                  {t("termsLink")}
                </Link>{" "}
                {t("andWord")}{" "}
                <Link
                  className="font-semibold text-primary transition-opacity hover:opacity-80"
                  href="/privacy"
                >
                  {t("privacyLink")}
                </Link>
                {t("agreeSuffix") === "." ? "." : ` ${t("agreeSuffix")}`}
              </span>
            </label>
            {errors.acceptTerms?.message ? (
              <p className="text-xs font-medium text-error">
                {errors.acceptTerms.message}
              </p>
            ) : null}
          </div>
        )}
      />

      <Button
        className="w-full uppercase"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting ? t("submitting") : t("submit")}
      </Button>

      <p className="text-center text-xs text-muted-foreground">
        {t("hasAccount")}{" "}
        <Link
          className="font-semibold text-foreground transition-colors hover:text-primary"
          href={loginHref}
        >
          {t("loginNow")}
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
