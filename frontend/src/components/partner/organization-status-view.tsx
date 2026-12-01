"use client";

import { authPageHref } from "@/utils/auth-redirect";

import {
  Check,
  CircleAlert,
  Copy,
  FileClock,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { getIntlLocale } from "@/i18n/locales";
import { SUPPORT_EMAIL } from "@/lib/brand";
import { refreshSession } from "@/services/auth-service";
import {
  ORGANIZATION_STATUS,
  type OrganizationApplication,
} from "@/types/organization";
import { cn } from "@/utils/cn";

type OrganizationStatusViewProps = {
  organization: OrganizationApplication;
  isRefreshing?: boolean;
  error?: string;
  onRefresh: () => void;
  onEdit: () => void;
  isOwner?: boolean;
};

const STATUS_VISUALS = {
  draft: {
    icon: FileClock,
    color: "text-warning",
  },
  pending: {
    icon: FileClock,
    color: "text-primary",
  },
  active: {
    icon: ShieldCheck,
    color: "text-success",
  },
  activeNeedsRefresh: {
    icon: ShieldCheck,
    color: "text-success",
  },
  rejected: {
    icon: CircleAlert,
    color: "text-error",
  },
  suspended: {
    icon: ShieldOff,
    color: "text-error",
  },
  unknown: {
    icon: CircleAlert,
    color: "text-primary",
  },
} as const;

type StatusStateKey = keyof typeof STATUS_VISUALS;

export function OrganizationStatusView({
  organization,
  isRefreshing,
  error,
  onRefresh,
  onEdit,
  isOwner = false,
}: OrganizationStatusViewProps) {
  const t = useTranslations("account");
  const locale = useLocale();
  const router = useRouter();
  const [isCopying, setIsCopying] = useState(false);
  const [isEnteringOw, setIsEnteringOw] = useState(false);
  const isDraft = organization.status === ORGANIZATION_STATUS.draft;
  const isPending = organization.status === ORGANIZATION_STATUS.pending;
  const isActive = organization.status === ORGANIZATION_STATUS.active;
  const isRejected = organization.status === ORGANIZATION_STATUS.rejected;
  const isSuspended = organization.status === ORGANIZATION_STATUS.suspended;
  const statusKey: StatusStateKey = isDraft
    ? "draft"
    : isPending
      ? "pending"
      : isActive
        ? isOwner
          ? "active"
          : "activeNeedsRefresh"
        : isRejected
          ? "rejected"
          : isSuspended
            ? "suspended"
            : "unknown";
  const visual = STATUS_VISUALS[statusKey];
  const content = {
    icon: visual.icon,
    color: visual.color,
    label: t(`partner.status.states.${statusKey}.label`),
    title: t(`partner.status.states.${statusKey}.title`),
    subtitle: t(`partner.status.states.${statusKey}.subtitle`),
    description: t(`partner.status.states.${statusKey}.description`),
  };
  const Icon = content.icon;
  const submittedAt = organization.submittedAtUtc || organization.createdAtUtc;
  const submittedDate = submittedAt ? new Date(submittedAt) : null;
  const formattedDate =
    submittedDate && !Number.isNaN(submittedDate.getTime())
      ? new Intl.DateTimeFormat(getIntlLocale(locale), {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          timeZone: "Asia/Ho_Chi_Minh",
        }).format(submittedDate)
      : null;

  async function copyId() {
    if (isCopying) return;
    setIsCopying(true);
    try {
      await navigator.clipboard.writeText(organization.id);
      toast.success(t("partner.status.copySuccess"));
    } catch {
      toast.error(t("partner.status.copyError"));
    } finally {
      setIsCopying(false);
    }
  }

  async function enterOwPortal() {
    if (isEnteringOw) return;

    setIsEnteringOw(true);

    try {
      await refreshSession();
      router.push("/own");
      router.refresh();
    } catch {
      toast.error(t("partner.status.sessionRefreshError"));
      router.push(authPageHref("/login", "/own"));
    } finally {
      setIsEnteringOw(false);
    }
  }

  const progressSteps = [
    t("partner.status.progressSteps.businessProfile"),
    t("partner.status.progressSteps.underReview"),
    t("partner.status.progressSteps.supplierActivated"),
  ];

  return (
    <section
      aria-labelledby="organization-status-heading"
      className="mx-auto flex min-h-[560px] max-w-lg flex-col items-center pb-16 pt-8 text-center sm:pt-12"
    >
      <Icon
        aria-hidden="true"
        className={cn("size-8 stroke-[1.5]", content.color)}
      />
      <h1
        aria-live="polite"
        className="mt-8 text-2xl font-bold tracking-tight text-foreground"
        id="organization-status-heading"
      >
        {content.title}
      </h1>
      <p className="mt-2 text-sm font-semibold text-foreground">
        {content.subtitle}
      </p>
      <p className="mt-3 max-w-md text-sm leading-6 text-muted-foreground">
        {content.description}
      </p>

      {(isDraft || isPending || isActive) && (
        <ol
          aria-label={t("partner.status.progressAriaLabel")}
          className="relative mt-9 grid w-full max-w-sm grid-cols-3"
        >
          <li
            aria-hidden="true"
            className="absolute left-[16.67%] right-[16.67%] top-3.5 h-px bg-border"
          >
            <span
              className={cn(
                "block h-full",
                isActive
                  ? "w-full bg-success"
                  : isPending
                    ? "w-1/2 bg-success"
                    : "w-0",
              )}
            />
          </li>
          {progressSteps.map((label, index) => {
              const completed = (index === 0 && !isDraft) || isActive;
              const current =
                (isDraft && index === 0) || (isPending && index === 1);
              return (
                <li
                  aria-current={
                    current || (isActive && index === 2) ? "step" : undefined
                  }
                  className="relative flex flex-col items-center gap-2"
                  key={label}
                >
                  <span
                    className={cn(
                      "grid size-7 place-items-center rounded-full border bg-background",
                      completed
                        ? "border-success bg-success text-white"
                        : current
                          ? "border-primary text-primary"
                          : "border-border bg-slate-50 text-slate-300",
                    )}
                  >
                    {completed ? (
                      <Check aria-hidden="true" className="size-4" />
                    ) : (
                      <span
                        className={cn(
                          "size-2.5 rounded-full",
                          current ? "bg-primary" : "bg-slate-300",
                        )}
                      />
                    )}
                  </span>
                  <span
                    className={cn(
                      "text-[11px] sm:text-xs",
                      completed || current
                        ? "font-medium text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    {label}
                  </span>
                </li>
              );
            })}
        </ol>
      )}

      <div className="mt-10 w-full max-w-md rounded-xl border border-border/60 p-5 text-left sm:p-6">
        <h2 className="text-sm font-semibold text-foreground">
          {t("partner.status.infoTitle")}
        </h2>
        <dl className="mt-4 space-y-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-muted-foreground">
              {t("partner.status.applicationId")}
            </dt>
            <dd className="flex items-center gap-1.5">
              <code
                className="rounded border border-border/60 px-2 py-1 text-xs font-semibold"
                title={organization.id}
              >
                {organization.id.length > 14
                  ? `${organization.id.slice(0, 6)}…${organization.id.slice(-4)}`
                  : organization.id}
              </code>
              <Button
                aria-label={t("partner.status.copyIdAriaLabel")}
                className="size-8"
                disabled={isCopying}
                onClick={() => void copyId()}
                size="icon"
                type="button"
                variant="ghost"
              >
                <Copy aria-hidden="true" className="size-3.5" />
              </Button>
            </dd>
          </div>
          {formattedDate && (
            <div className="flex flex-wrap justify-between gap-2">
              <dt className="text-muted-foreground">
                {t("partner.status.submittedDate")}
              </dt>
              <dd className="text-foreground">{formattedDate}</dd>
            </div>
          )}
          <div className="flex flex-wrap justify-between gap-2">
            <dt className="text-muted-foreground">
              {t("partner.status.statusLabel")}
            </dt>
            <dd
              className={cn(
                "flex items-center gap-1.5 text-xs font-semibold",
                content.color,
              )}
            >
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-current"
              />
              {content.label}
            </dd>
          </div>
        </dl>

        {isRejected && organization.rejectionReason && (
          <div className="mt-5 rounded-lg bg-error/5 p-3 text-sm">
            <p className="font-semibold text-error">
              {t("partner.status.rejectionReason")}
            </p>
            <p className="mt-1 whitespace-pre-wrap break-words leading-6 text-foreground">
              {organization.rejectionReason}
            </p>
          </div>
        )}

        {Boolean((isDraft || isRejected) && organization.missingRequirements?.length) && (
          <div className="mt-5 rounded-lg border border-warning/30 bg-warning/10 p-3.5 text-left text-sm">
            <p className="font-semibold text-foreground">
              {t("partner.status.missingRequirementsTitle")}
            </p>
            <ul className="mt-2 list-inside list-disc space-y-1 text-xs sm:text-sm text-foreground">
              {organization.missingRequirements?.map((req, idx) => (
                <li key={idx}>{req}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {error && (
        <p className="mt-4 max-w-md text-sm text-error" role="alert">
          {error}
        </p>
      )}
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        {isDraft && (
          <Button disabled={isRefreshing} onClick={onEdit} type="button">
            {t("partner.status.actions.continueDraft")}
          </Button>
        )}
        {isRejected && (
          <Button disabled={isRefreshing} onClick={onEdit} type="button">
            {t("partner.status.actions.editAndResubmit")}
          </Button>
        )}
        {isActive && (
          <Button
            disabled={isEnteringOw}
            onClick={() => {
              void enterOwPortal();
            }}
            type="button"
          >
            {isEnteringOw
              ? t("partner.status.actions.updatingPermissions")
              : isOwner
                ? t("partner.status.actions.enterPortal")
                : t("partner.status.actions.refreshAndEnterPortal")}
          </Button>
        )}
        {isSuspended && SUPPORT_EMAIL && (
          <Button asChild>
            <a href={`mailto:${SUPPORT_EMAIL}`}>
              {t("partner.status.actions.contactSupport")}
            </a>
          </Button>
        )}
        <Button
          disabled={isRefreshing}
          onClick={onRefresh}
          size="sm"
          type="button"
          variant="ghost"
        >
          <RefreshCw
            aria-hidden="true"
            className={cn("size-3.5", isRefreshing && "animate-spin")}
          />
          {isRefreshing
            ? t("partner.status.actions.checking")
            : t("partner.status.actions.checkStatusAgain")}
        </Button>
      </div>
    </section>
  );
}
