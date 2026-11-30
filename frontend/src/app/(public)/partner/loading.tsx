import { LoaderCircle } from "lucide-react";
import { getTranslations } from "next-intl/server";

export default async function PartnerLoading() {
  const t = await getTranslations("account");

  return (
    <div
      aria-busy="true"
      className="flex min-h-[560px] flex-1 flex-col items-center justify-center gap-3 py-16"
      role="status"
    >
      <LoaderCircle aria-hidden="true" className="size-8 animate-spin text-primary" />
      <p className="text-sm text-muted-foreground">{t("partner.loading")}</p>
    </div>
  );
}
