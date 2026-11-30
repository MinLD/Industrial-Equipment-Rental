import { getTranslations } from "next-intl/server";

import { RegisterForm } from "@/components/auth/register-form";

export async function RegisterView({ returnTo = "/" }: { returnTo?: string }) {
  const t = await getTranslations("auth.register");

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight text-foreground">
        {t("title")}
      </h1>
      <RegisterForm returnTo={returnTo} />
    </>
  );
}
