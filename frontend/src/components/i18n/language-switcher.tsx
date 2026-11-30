"use client";

import { Check, ChevronDown, Search, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";

import { setLocaleAction } from "@/i18n/actions";
import {
  LOCALE_METADATA,
  SUPPORTED_LOCALES,
  type AppLocale,
} from "@/i18n/locales";
import { setClientLocaleCookie } from "@/i18n/pure";
import { cn } from "@/utils/cn";

type LanguageSwitcherProps = {
  className?: string;
  variant?: "topbar" | "default" | "mobile";
};

function LocaleFlag({
  locale,
  className,
}: {
  locale: AppLocale;
  className?: string;
}) {
  if (locale === "vi") {
    return (
      <svg
        aria-hidden="true"
        className={cn(
          "h-3.5 w-5 shrink-0 overflow-hidden rounded-[2px] ring-1 ring-black/10",
          className,
        )}
        viewBox="0 0 30 20"
      >
        <rect width="30" height="20" fill="#DA251D" />
        <polygon
          fill="#FFCD00"
          points="15,4 16.76,9.42 22.46,9.42 17.85,12.77 19.61,18.19 15,14.84 10.39,18.19 12.15,12.77 7.54,9.42 13.24,9.42"
        />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      className={cn(
        "h-3.5 w-5 shrink-0 overflow-hidden rounded-[2px] ring-1 ring-black/10",
        className,
      )}
      viewBox="0 0 30 20"
    >
      <rect width="30" height="20" fill="#012169" />
      <path d="M0,0 L30,20 M30,0 L0,20" stroke="#FFFFFF" strokeWidth="4" />
      <path d="M0,0 L30,20 M30,0 L0,20" stroke="#C8102E" strokeWidth="2" />
      <path d="M15,0 V20 M0,10 H30" stroke="#FFFFFF" strokeWidth="6.5" />
      <path d="M15,0 V20 M0,10 H30" stroke="#C8102E" strokeWidth="3.8" />
    </svg>
  );
}

export function LanguageSwitcher({
  className,
  variant = "default",
}: LanguageSwitcherProps) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("navigation.languageSwitcher");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const popoverId = useId();

  const currentMeta = LOCALE_METADATA[locale];

  const filteredLocales = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) {
      return SUPPORTED_LOCALES;
    }

    return SUPPORTED_LOCALES.filter((item) => {
      const meta = LOCALE_METADATA[item];
      return (
        meta.nativeLabel.toLowerCase().includes(normalizedQuery) ||
        meta.englishLabel.toLowerCase().includes(normalizedQuery) ||
        meta.shortLabel.toLowerCase().includes(normalizedQuery) ||
        meta.code.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [query]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      const frame = requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [isOpen]);

  function handleSelectLocale(nextLocale: AppLocale) {
    setIsOpen(false);
    setQuery("");

    if (nextLocale === locale || isPending) {
      return;
    }

    setClientLocaleCookie(nextLocale);

    startTransition(async () => {
      await setLocaleAction(nextLocale);
      router.refresh();
    });
  }

  if (variant === "mobile") {
    return (
      <div
        aria-label={t("ariaLabel")}
        className={cn("flex items-center justify-between gap-2", className)}
        role="group"
      >
        <span className="text-sm font-medium text-muted-foreground">
          {t("label")}
        </span>
        <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-muted/50 p-0.5">
          {SUPPORTED_LOCALES.map((item) => {
            const isActive = item === locale;
            const meta = LOCALE_METADATA[item];
            return (
              <button
                key={item}
                aria-current={isActive ? "true" : undefined}
                aria-label={meta.nativeLabel}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors disabled:cursor-wait",
                  isActive
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
                disabled={isPending}
                onClick={() => handleSelectLocale(item)}
                type="button"
              >
                <LocaleFlag locale={item} />
                <span>{meta.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const isTopbar = variant === "topbar";

  return (
    <div className={cn("relative inline-flex", className)} ref={containerRef}>
      <button
        aria-controls={popoverId}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={t("ariaLabel")}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1.5 rounded-md transition-colors disabled:cursor-wait",
          isTopbar
            ? "h-6 px-1.5 text-[11px] font-semibold text-navy-foreground/90 hover:bg-navy-foreground/10 hover:text-navy-foreground"
            : "h-9 border border-border bg-background/95 px-2.5 text-sm font-semibold text-foreground hover:border-primary/40 hover:bg-muted/60",
          isOpen && !isTopbar && "border-primary/40 bg-muted/60",
        )}
        disabled={isPending}
        onClick={() => {
          setIsOpen((prev) => {
            const next = !prev;
            if (!next) {
              setQuery("");
            }
            return next;
          });
        }}
        title={currentMeta.nativeLabel}
        type="button"
      >
        <LocaleFlag locale={locale} />
        <span>{currentMeta.shortLabel}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-3.5 transition-transform duration-150",
            isTopbar ? "text-navy-foreground/75" : "text-muted-foreground",
            isOpen && "rotate-180",
          )}
        />
      </button>

      {isOpen ? (
        <div
          aria-label={t("title")}
          className="absolute right-0 top-full z-50 mt-2 w-72 rounded-2xl border border-border bg-background p-4 text-left text-foreground shadow-xl"
          id={popoverId}
          role="dialog"
        >
          <div className="mb-3 flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {t("displayLanguage")}
              </p>
              <p className="mt-0.5 text-base font-bold text-foreground">
                {t("title")}
              </p>
            </div>
            <button
              aria-label={t("closeAriaLabel")}
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              onClick={() => {
                setIsOpen(false);
                setQuery("");
              }}
              type="button"
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="relative mb-3">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              ref={searchInputRef}
              className="h-10 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary"
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("searchPlaceholder")}
              type="text"
              value={query}
            />
          </div>

          <div className="space-y-1.5" role="listbox">
            {filteredLocales.length > 0 ? (
              filteredLocales.map((item) => {
                const isActive = item === locale;
                const meta = LOCALE_METADATA[item];
                return (
                  <button
                    key={item}
                    aria-selected={isActive}
                    className={cn(
                      "flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors disabled:cursor-wait",
                      isActive
                        ? "border-foreground/25 bg-muted/70"
                        : "border-transparent hover:bg-muted/50",
                    )}
                    disabled={isPending}
                    onClick={() => handleSelectLocale(item)}
                    role="option"
                    type="button"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <LocaleFlag className="h-4 w-6" locale={item} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-foreground">
                          {meta.nativeLabel}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {meta.englishLabel}
                        </span>
                      </span>
                    </span>
                    {isActive ? (
                      <Check
                        aria-hidden="true"
                        className="size-4 shrink-0 text-foreground"
                      />
                    ) : null}
                  </button>
                );
              })
            ) : (
              <p className="py-4 text-center text-xs text-muted-foreground">
                {t("emptySearch")}
              </p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
