"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Search, X } from "lucide-react";

import { ProductImage } from "@/components/products/product-image";
import { getProductThumbnailSrc } from "@/utils/product-image";
import { Skeleton } from "@/components/ui/skeleton";
import { EQUIPMENT_SEARCH_MIN_LENGTH } from "@/config/equipment-search";
import { PRODUCT_BROWSE_PATH, productBrowseHref } from "@/config/product-browse";
import { useEquipmentSearch } from "@/hooks/use-equipment-search";
import { useEquipmentRecommendations } from "@/hooks/use-equipment-recommendations";
import { getEquipmentListingName } from "@/utils/inventory";
import { usePublicArea } from "@/providers/public-area-provider";
import { publicAreaParams } from "@/lib/locations/public-area";
import { PublicAreaSelector } from "./public-area-selector";

export function EquipmentSearch({ userId }: { userId: string | null }) {
  const t = useTranslations("navigation.search");
  const tCommon = useTranslations("common.actions");
  const tCard = useTranslations("products.card");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { area } = usePublicArea();
  const areaParams = publicAreaParams(area);
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const routeKeyword = pathname === PRODUCT_BROWSE_PATH ? searchParams.get("q") ?? "" : "";
  const [draft, setDraft] = useState({ routeKey, value: routeKeyword });
  const keyword = draft.routeKey === routeKey ? draft.value : routeKeyword;
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const optionRefs = useRef<Array<HTMLElement | null>>([]);
  const isKeyboardNavigation = useRef(false);
  const id = useId();
  const listId = `${id}-suggestions`;
  const search = useEquipmentSearch(keyword, isOpen);
  const trimmedKeyword = keyword.trim();
  const isRecommended = !trimmedKeyword;
  const recommendations = useEquipmentRecommendations(userId, isOpen && isRecommended);
  const suggestions = isRecommended
    ? recommendations.data?.items ?? []
    : search.suggestions;
  const isLoading = isRecommended ? recommendations.isPending : search.isLoadingSuggestions;
  const isError = isRecommended ? recommendations.isError : search.isError;
  const showPanel = isOpen;
  const activeSuggestion = suggestions[activeIndex];
  const panelTitle = isRecommended ? t("recommendedTitle") : t("suggestionsTitle");

  function close() {
    setIsOpen(false);
    setActiveIndex(-1);
  }

  function clearKeyword() {
    setDraft({ routeKey, value: "" });
    setActiveIndex(-1);
    setIsOpen(true);
    inputRef.current?.focus();
    if (pathname === PRODUCT_BROWSE_PATH && routeKeyword) {
      router.push(productBrowseHref(areaParams));
    }
  }

  useEffect(() => {
    if (!isOpen) return;
    function handleOutsideClick(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !ref.current?.contains(event.target)
      ) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    }
    document.addEventListener("pointerdown", handleOutsideClick);
    return () =>
      document.removeEventListener("pointerdown", handleOutsideClick);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !isKeyboardNavigation.current) return;
    const list = listRef.current;
    const option = optionRefs.current[activeIndex];
    if (!list || !option) return;

    const listBounds = list.getBoundingClientRect();
    const optionBounds = option.getBoundingClientRect();
    if (optionBounds.top < listBounds.top) {
      list.scrollTop += optionBounds.top - listBounds.top;
    } else if (optionBounds.bottom > listBounds.bottom) {
      list.scrollTop += optionBounds.bottom - listBounds.bottom;
    }
  }, [activeIndex, isOpen]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    close();
    router.push(
      productBrowseHref({ ...areaParams, q: trimmedKeyword || undefined }),
    );
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setIsOpen(true);
      const count = suggestions.length;
      if (!count) return;
      isKeyboardNavigation.current = true;
      setActiveIndex((current) =>
        event.key === "ArrowDown"
          ? (current + 1) % count
          : current < 0
            ? count - 1
            : (current - 1 + count) % count,
      );
    } else if (event.key === "Enter" && showPanel && activeSuggestion) {
      event.preventDefault();
      if (activeSuggestion.availableQuantity <= 0) return;
      close();
      router.push(`/products/${encodeURIComponent(activeSuggestion.id)}`);
    }
  }

  return (
    <div
      className="relative min-w-0 flex-1"
      ref={ref}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      <form
        action={PRODUCT_BROWSE_PATH}
        aria-label={t("formAriaLabel")}
        className="flex h-11 min-w-0 overflow-hidden rounded border border-primary md:h-9"
        method="get"
        onSubmit={submit}
      >
        <label className="sr-only" htmlFor={id}>
          {t("formAriaLabel")}
        </label>
        <div className="flex min-w-0 flex-1 items-center gap-1 px-1 text-muted-foreground focus-within:text-primary-ink md:gap-2 md:px-3">
          <button
            aria-label={t("submitAriaLabel")}
            className="flex h-full w-9 shrink-0 cursor-pointer items-center justify-center rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:size-5"
            type="submit"
          >
            <Search aria-hidden="true" className="size-4" />
          </button>
          <input
            aria-activedescendant={
              showPanel && activeSuggestion
                ? `${id}-option-${activeIndex}`
                : undefined
            }
            aria-autocomplete="list"
            aria-controls={showPanel ? listId : undefined}
            aria-expanded={showPanel}
            aria-haspopup="listbox"
            autoComplete="off"
            data-equipment-search-input
            className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground md:text-sm"
            id={id}
            maxLength={200}
            name="q"
            onChange={(event) => {
              const nextKeyword = event.target.value;
              if (!nextKeyword) {
                clearKeyword();
                return;
              }
              setDraft({ routeKey, value: nextKeyword });
              setActiveIndex(-1);
              setIsOpen(true);
            }}
            onClick={() => setIsOpen(true)}
            onFocus={() => setIsOpen(true)}
            onKeyDown={handleKeyDown}
            placeholder={t("placeholder")}
            role="combobox"
            ref={inputRef}
            type="text"
            value={keyword}
          />
          {keyword ? (
            <button
              aria-label={t("clearAriaLabel")}
              className="flex h-full w-8 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:size-5"
              onClick={clearKeyword}
              type="button"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          ) : null}
        </div>
        <PublicAreaSelector />
      </form>
      {showPanel ? (
        <div className="absolute inset-x-0 top-[calc(100%+0.5rem)] z-50 overflow-hidden overscroll-y-contain rounded-lg border border-border bg-background shadow-lg">
          <div className="px-3.5 py-2.5 text-xs font-semibold">
            {panelTitle}
          </div>
          {!isRecommended && !search.canSearch ? (
            <p
              className="px-3.5 pb-3 text-xs text-muted-foreground"
              role="status"
            >
              {t("minLengthHint", { minLength: EQUIPMENT_SEARCH_MIN_LENGTH })}
            </p>
          ) : isLoading ? (
            <div
              aria-label={isRecommended ? t("loadingRecommendations") : t("searchingEquipment")}
              className="space-y-3 px-3.5 pb-3"
              role="status"
            >
              {Array.from({ length: 3 }, (_, index) => (
                <div className="flex items-center gap-3" key={index}>
                  <Skeleton className="size-12 shrink-0" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-3/4" />
                    <Skeleton className="h-3 w-1/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : isError ? (
            <div className="space-y-2 px-3.5 pb-3 text-xs" role="alert">
              <p className="text-muted-foreground">
                {t("loadSuggestionsError")}
              </p>
              <button
                className="cursor-pointer font-semibold text-primary"
                onClick={() => void (isRecommended ? recommendations.refetch() : search.refetch())}
                type="button"
              >
                {tCommon("retry")}
              </button>
            </div>
          ) : !suggestions.length ? (
            <p
              className="px-3.5 pb-3 text-xs text-muted-foreground"
              role="status"
            >
              {isRecommended ? t("emptyRecommendations") : t("emptyResults")}
            </p>
          ) : null}
          <ul
            aria-label={panelTitle}
            className={`max-h-[min(22rem,calc(100dvh-14rem))] overflow-y-auto overscroll-y-contain ${isRecommended ? "grid sm:grid-cols-2" : ""}`}
            id={listId}
            ref={listRef}
            role="listbox"
          >
            {suggestions.map((product, index) => {
              const name = getEquipmentListingName(product);
              const src = getProductThumbnailSrc(product);
              if (product.availableQuantity <= 0) {
                return (
                  <li key={product.id} role="presentation">
                    <div
                      aria-disabled="true"
                      aria-selected={index === activeIndex}
                      className="flex items-center gap-3 px-3.5 py-2.5"
                      id={`${id}-option-${index}`}
                      ref={(element) => {
                        optionRefs.current[index] = element;
                      }}
                      role="option"
                    >
                      <div className="relative size-12 shrink-0 overflow-hidden rounded border border-border bg-muted/30">
                        <ProductImage compact name={name} role="thumbnail" sizes="48px" src={src} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{name}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{tCard("unavailable")}</p>
                      </div>
                    </div>
                  </li>
                );
              }
              return (
                <li key={product.id} role="presentation">
                  <Link
                    aria-label={name}
                    aria-selected={index === activeIndex}
                    className={`flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-hover-accent hover:text-hover-accent-foreground ${index === activeIndex ? "bg-hover-accent text-hover-accent-foreground" : ""}`}
                    href={`/products/${encodeURIComponent(product.id)}`}
                    id={`${id}-option-${index}`}
                    onClick={close}
                    onPointerEnter={() => {
                      isKeyboardNavigation.current = false;
                      setActiveIndex(index);
                    }}
                    prefetch={false}
                    ref={(element) => {
                      optionRefs.current[index] = element;
                    }}
                    role="option"
                    tabIndex={-1}
                  >
                    <div className="relative size-12 shrink-0 overflow-hidden rounded border border-border">
                      <ProductImage
                        compact
                        imageClassName="object-contain"
                        name={name}
                        role="thumbnail"
                        sizes="48px"
                        src={src}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{name}</p>
                      {product.model ? (
                        <p className="mt-1 truncate text-xs text-muted-foreground">
                          {t("modelLabel", { model: product.model })}
                        </p>
                      ) : null}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
          {!isRecommended && search.canSearch ? (
            <Link
              className="block truncate border-t border-border px-3.5 py-3 text-xs font-semibold text-foreground hover:bg-hover-accent"
              href={productBrowseHref({ ...areaParams, q: trimmedKeyword })}
              onClick={close}
              prefetch={false}
            >
              {t("viewAllResults", { keyword: trimmedKeyword })}
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
