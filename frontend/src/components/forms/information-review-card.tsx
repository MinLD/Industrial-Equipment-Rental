"use client";

import { Pencil } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { getIntlLocale } from "@/i18n/locales";

type InformationReviewCardProps = {
  children: ReactNode;
  disabled?: boolean;
  onEdit?: () => void;
  title: string;
};

export function InformationReviewCard({
  children,
  disabled,
  onEdit,
  title,
}: InformationReviewCardProps) {
  const tActions = useTranslations("common.actions");
  const locale = useLocale();
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className="min-w-0 rounded-xl border border-border/60 bg-background p-5 sm:p-6"
    >
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-foreground" id={titleId}>
          {title}
        </h2>
        {onEdit ? (
          <Button
            aria-label={tActions("editItem", {
              item: title.toLocaleLowerCase(getIntlLocale(locale)),
            })}
            disabled={disabled}
            className="shrink-0"
            onClick={onEdit}
            size="sm"
            type="button"
            variant="ghost"
          >
            <Pencil aria-hidden="true" className="size-3.5" /> {tActions("edit")}
          </Button>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export function InformationReviewList({
  rows,
}: {
  rows: readonly { label: string; value?: ReactNode }[];
}) {
  const tForms = useTranslations("common.forms");
  return (
    <dl className="space-y-3 text-sm">
      {rows.map(({ label, value }) => (
        <div
          className="grid gap-1 sm:grid-cols-[200px_minmax(0,1fr)] sm:gap-5"
          key={label}
        >
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="min-w-0 whitespace-pre-line break-words text-foreground">
            {value == null || value === "" ? (
              <span className="text-muted-foreground">{tForms("notProvided")}</span>
            ) : value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
