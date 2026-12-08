"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCheck,
  CheckCircle2,
  ExternalLink,
  Info,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Suspense, useCallback } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  NOTIFICATION_QUERY_KEYS,
  useNotification,
} from "@/providers/notification-provider";
import { getNotifications } from "@/services/notification-service";
import type {
  NotificationCategoryFilter,
  NotificationListItem,
  NotificationListResponse,
  NotificationSeverity,
  NotificationStatusFilter,
} from "@/types/notifications";
import { cn } from "@/utils/cn";
import {
  formatNotificationBody,
  formatNotificationTitle,
  formatVietnameseNotificationTime,
  NOTIFICATION_CATEGORY_LABELS,
} from "@/utils/notification-format";
import { isSafeRelativeUrl } from "@/utils/safe-url";

const CATEGORY_VALUES: Array<NotificationCategoryFilter | "all"> = [
  "all",
  "ORDER",
  "PAYMENT",
  "HANDOVER",
  "RETURN",
];

const STATUS_VALUES: Array<NotificationStatusFilter> = [
  "all",
  "unread",
];

function SeverityBadge({
  severity,
}: {
  severity: NotificationSeverity | string;
}) {
  const t = useTranslations("notifications");
  const norm = severity?.toUpperCase();
  switch (norm) {
    case "SUCCESS":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
          <CheckCircle2 className="size-3.5" aria-hidden="true" />
          <span>{t("severities.SUCCESS")}</span>
        </span>
      );
    case "WARNING":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">
          <AlertTriangle className="size-3.5" aria-hidden="true" />
          <span>{t("severities.WARNING")}</span>
        </span>
      );
    case "ERROR":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive dark:bg-destructive/20">
          <AlertCircle className="size-3.5" aria-hidden="true" />
          <span>{t("severities.ERROR")}</span>
        </span>
      );
    case "INFO":
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-950/40 dark:text-blue-400">
          <Info className="size-3.5" aria-hidden="true" />
          <span>{t("severities.INFO")}</span>
        </span>
      );
  }
}

function NotificationInboxItem({
  item,
  onItemClick,
  isMarkingRead,
}: {
  item: NotificationListItem;
  onItemClick: (item: NotificationListItem) => void;
  isMarkingRead: boolean;
}) {
  const t = useTranslations("notifications");
  const { isItemRead } = useNotification();
  const isRead = isItemRead(item);
  const categoryLabel =
    item.category === "ORDER" ||
    item.category === "PAYMENT" ||
    item.category === "HANDOVER" ||
    item.category === "RETURN"
      ? t(`categories.${item.category}`)
      : (NOTIFICATION_CATEGORY_LABELS[item.category] ?? item.category);

  return (
    <div
      className={cn(
        "group relative flex flex-col justify-between gap-3 rounded-xl border p-5 transition-all cursor-pointer hover:bg-hover-accent hover:shadow-xs",
        !isRead
          ? "bg-hover-accent border-border"
          : "bg-card border-border hover:border-border/80",
      )}
      onClick={() => onItemClick(item)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onItemClick(item);
        }
      }}
    >
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <SeverityBadge severity={item.severity} />
          <span className="rounded bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            {categoryLabel}
          </span>
          <span className="text-xs text-muted-foreground">
            {formatVietnameseNotificationTime(item.occurredAt)}
          </span>
          {!isRead && (
            <span className="inline-flex items-center rounded-full bg-hover-accent px-2 py-0.5 text-[11px] font-medium text-primary">
              {t("inbox.unreadBadge")}
            </span>
          )}
        </div>

        <h3
          className={cn(
            "text-base leading-snug",
            !isRead
              ? "font-bold text-foreground"
              : "font-semibold text-foreground/90",
          )}
        >
          {formatNotificationTitle(item.title)}
        </h3>

        <p className="text-sm leading-relaxed text-muted-foreground">
          {formatNotificationBody(item.body)}
        </p>
      </div>

      {isMarkingRead && (
        <div className="flex shrink-0 items-center gap-2 sm:self-center">
          <Loader2
            className="size-4 animate-spin text-muted-foreground"
            aria-hidden="true"
          />
        </div>
      )}
    </div>
  );
}

type NotificationInboxContentProps = {
  basePath?: string;
  initialData?: NotificationListResponse | null;
  initialParams?: {
    page?: number;
    status?: NotificationStatusFilter;
    category?: string;
  };
};

function NotificationInboxContent({
  basePath = "/notifications",
  initialData,
  initialParams,
}: NotificationInboxContentProps) {
  const t = useTranslations("notifications");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const {
    userId,
    unreadCount,
    markAsRead,
    markAllAsRead,
    isMarkingRead,
    isMarkingAllRead,
  } = useNotification();

  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const statusParam = (searchParams.get("status") ??
    "all") as NotificationStatusFilter;
  const currentStatus: NotificationStatusFilter =
    statusParam === "unread" ? "unread" : "all";
  const categoryParam = searchParams.get("category") ?? "all";
  const currentCategory = categoryParam;

  const updateFilters = useCallback(
    (updates: {
      status?: NotificationStatusFilter;
      category?: string;
      page?: number;
    }) => {
      const params = new URLSearchParams(searchParams.toString());

      if (updates.status !== undefined) {
        if (updates.status === "all") {
          params.delete("status");
        } else {
          params.set("status", updates.status);
        }
        params.delete("page");
      }

      if (updates.category !== undefined) {
        if (updates.category === "all") {
          params.delete("category");
        } else {
          params.set("category", updates.category);
        }
        params.delete("page");
      }

      if (updates.page !== undefined) {
        if (updates.page <= 1) {
          params.delete("page");
        } else {
          params.set("page", String(updates.page));
        }
      }

      const qs = params.toString();
      router.push(qs ? `${pathname || basePath}?${qs}` : pathname || basePath);
    },
    [basePath, pathname, router, searchParams],
  );

  const isMatchInitial =
    initialData &&
    page === (initialParams?.page ?? 1) &&
    currentStatus === (initialParams?.status ?? "all") &&
    currentCategory === (initialParams?.category ?? "all");
  const { data, isLoading, isError, refetch } =
    useQuery<NotificationListResponse>({
      queryKey: NOTIFICATION_QUERY_KEYS.list(userId, {
        page,
        pageSize: 20,
        status: currentStatus === "all" ? undefined : currentStatus,
        category: currentCategory === "all" ? undefined : currentCategory,
      }),
      queryFn: ({ signal }) =>
        getNotifications(
          {
            page,
            pageSize: 20,
            status: currentStatus === "all" ? undefined : currentStatus,
            category: currentCategory === "all" ? undefined : currentCategory,
          },
          signal,
        ),
      enabled: Boolean(userId),
      initialData: isMatchInitial ? initialData : undefined,
      initialDataUpdatedAt: 0,
      staleTime: 5_000,
    });

  const handleItemClick = async (
    item: NotificationListItem,
    explicitUrl?: string,
  ) => {
    const url =
      explicitUrl ??
      (item.isActionable && item.actionUrl && isSafeRelativeUrl(item.actionUrl)
        ? item.actionUrl
        : item.deepLinkUrl && isSafeRelativeUrl(item.deepLinkUrl)
          ? item.deepLinkUrl
          : null);

    if (!item.isRead) {
      try {
        await markAsRead(item.id);
      } catch {
        toast.error(t("inbox.markReadError"));
      }
    }

    if (url) {
      router.push(url);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllAsRead();
      toast.success(t("inbox.markAllReadSuccess"));
    } catch {
      toast.error(t("inbox.markAllReadError"));
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {t("inbox.title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("inbox.description")}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={unreadCount === 0 || isMarkingAllRead}
            onClick={() => void handleMarkAllRead()}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-foreground hover:text-primary transition-colors disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isMarkingAllRead ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCheck className="size-4 text-primary" aria-hidden="true" />
            )}
            <span>{t("inbox.markAllRead")}</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Status tabs */}
        <div className="inline-flex items-center gap-1.5 rounded-lg bg-muted p-1">
          {STATUS_VALUES.map((statusVal) => (
            <button
              key={statusVal}
              type="button"
              onClick={() => updateFilters({ status: statusVal })}
              className={cn(
                "rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                currentStatus === statusVal
                  ? "bg-background text-foreground shadow-xs font-semibold"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t(`statuses.${statusVal}`)}
              {statusVal === "unread" && unreadCount > 0 && (
                <span className="ml-1.5 rounded-full bg-primary px-1.5 py-0.2 text-[10px] text-primary-foreground">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Category select / buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORY_VALUES.map((catVal) => (
            <button
              key={catVal}
              type="button"
              onClick={() => updateFilters({ category: catVal })}
              className={cn(
                "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                currentCategory === catVal
                  ? "border-primary bg-hover-accent text-primary font-semibold"
                  : "border-border bg-background text-muted-foreground hover:bg-hover-accent hover:text-hover-accent-foreground",
              )}
            >
              {t(`categories.${catVal}`)}
            </button>
          ))}
        </div>
      </div>

      {/* Content list */}
      <div className="space-y-3">
        {isLoading ? (
          <div
            className="space-y-3"
            aria-busy="true"
            aria-label={t("inbox.loadingAria")}
          >
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="flex animate-pulse flex-col gap-3 rounded-lg border border-border/60 bg-card p-4"
              >
                <div className="flex gap-2">
                  <div className="h-5 w-20 rounded bg-muted" />
                  <div className="h-5 w-16 rounded bg-muted/70" />
                </div>
                <div className="h-5 w-3/5 rounded bg-muted" />
                <div className="h-4 w-4/5 rounded bg-muted/60" />
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-destructive/20 bg-destructive/5 p-10 text-center">
            <AlertCircle className="size-10 text-destructive" />
            <h3 className="mt-3 text-base font-semibold text-foreground">
              {t("inbox.loadErrorTitle")}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("inbox.loadErrorDescription")}
            </p>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void refetch()}
              className="mt-4 gap-1.5"
            >
              <RotateCcw className="size-3.5" />
              <span>{t("inbox.retry")}</span>
            </Button>
          </div>
        ) : data?.items?.length ? (
          <div className="space-y-2.5">
            {data.items.map((item) => (
              <NotificationInboxItem
                key={item.id}
                item={item}
                onItemClick={handleItemClick}
                isMarkingRead={isMarkingRead(item.id)}
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border p-12 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-muted">
              <CheckCircle2 className="size-6 text-muted-foreground" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-foreground">
              {t("inbox.emptyTitle")}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {currentStatus === "unread" || currentCategory !== "all"
                ? t("inbox.emptyFiltered")
                : t("inbox.emptyDefault")}
            </p>
          </div>
        )}
      </div>

      {/* Pagination */}
      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-border pt-4">
          <p className="text-xs text-muted-foreground">
            {t("inbox.paginationSummary", {
              page: data.page,
              totalPages: data.totalPages,
              totalCount: data.totalCount,
            })}
          </p>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={!data.hasPrevious || page <= 1}
              onClick={() => updateFilters({ page: page - 1 })}
              className="gap-1 cursor-pointer"
            >
              <ArrowLeft className="size-3.5" />
              <span>{t("inbox.prevPage")}</span>
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={!data.hasNext || page >= data.totalPages}
              onClick={() => updateFilters({ page: page + 1 })}
              className="gap-1 cursor-pointer"
            >
              <span>{t("inbox.nextPage")}</span>
              <ArrowRight className="size-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export type NotificationInboxViewProps = NotificationInboxContentProps;

export function NotificationInboxView(props: NotificationInboxViewProps) {
  return (
    <Suspense
      fallback={
        <div className="flex h-48 items-center justify-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <NotificationInboxContent {...props} />
    </Suspense>
  );
}
