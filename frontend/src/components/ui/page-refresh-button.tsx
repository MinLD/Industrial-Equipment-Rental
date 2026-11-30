"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export function PageRefreshButton({
  label,
  size = "sm",
  variant = "primary",
  className,
}: {
  label?: string;
  size?: "sm" | "md" | "lg" | "icon";
  variant?: "primary" | "secondary" | "ghost" | "default";
  className?: string;
}) {
  const tActions = useTranslations("common.actions");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      className={className}
      disabled={isPending}
      onClick={() => {
        startTransition(() => {
          router.refresh();
        });
      }}
      size={size}
      type="button"
      variant={variant}
    >
      {isPending ? tActions("loading") : (label ?? tActions("retry"))}
    </Button>
  );
}
