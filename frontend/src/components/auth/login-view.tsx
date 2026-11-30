import { getTranslations } from "next-intl/server";

import { LoginForm } from "@/components/auth/login-form";

export async function LoginView({ returnTo = "/", loginRequired = false }: { returnTo?: string; loginRequired?: boolean }) {
  const t = await getTranslations("auth.login");

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight text-foreground">
        {t("title")}
      </h1>
      <LoginForm loginRequired={loginRequired} returnTo={returnTo} />
    </>
  );
}
