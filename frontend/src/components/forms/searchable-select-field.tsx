"use client";

import { Check, ChevronDown, Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Popover } from "radix-ui";
import { forwardRef, useContext, useEffect, useId, useMemo, useRef, useState } from "react";

import { FormDrawerPortalContext } from "@/components/forms/form-drawer";
import { Input } from "@/components/ui/input";
import { getIntlLocale } from "@/i18n/locales";
import { cn } from "@/utils/cn";

export type SelectOption = { label: string; value: string };

type SearchableSelectFieldProps = {
  disabled?: boolean;
  error?: string;
  id?: string;
  label: string;
  hideLabel?: boolean;
  /** Enables scroll locking in dialogs that do not provide a FormDrawer portal. */
  modal?: boolean;
  onBlur?: () => void;
  onChange: (value: string) => void;
  options: readonly SelectOption[];
  placeholder?: string;
  required?: boolean;
  searchable?: boolean;
  value: string;
};
function normalizeSearch(value: string) {
  return value
    .toLocaleLowerCase("vi")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

export const SearchableSelectField = forwardRef<
  HTMLButtonElement,
  SearchableSelectFieldProps
>(
  (
    {
      disabled = false,
      error,
      id,
      label,
      hideLabel = false,
      modal = false,
      onBlur,
      onChange,
      options,
      placeholder,
      required,
      searchable = true,
      value,
    },
    ref,
  ) => {
    const drawerContainer = useContext(FormDrawerPortalContext);
    const tForms = useTranslations("common.forms");
    const locale = useLocale();
    const intlLocale = getIntlLocale(locale);
    const resolvedPlaceholder = placeholder ?? tForms("selectOptionPlaceholder");
    const generatedId = useId();
    const fieldId = id ?? generatedId;
    const listId = `${fieldId}-options`;
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const [activeIndex, setActiveIndex] = useState(0);
    const [keyboardHighlight, setKeyboardHighlight] = useState(false);
    const tabbingOut = useRef(false);
    const openedByTouch = useRef(false);
    const searchRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const selectedOption = options.find((option) => option.value === value);
    const indexedOptions = useMemo(
      () => options.map((option) => ({
        ...option,
        searchText: normalizeSearch(option.label),
      })),
      [options],
    );
    const tokens = normalizeSearch(query).trim().split(/\s+/).filter(Boolean);
    const filtered = indexedOptions.filter((option) =>
      tokens.every((token) => option.searchText.includes(token)),
    );

    useEffect(() => {
      const list = listRef.current;
      if (!open || !list) return;

      const option = list.children[activeIndex];
      if (!(option instanceof HTMLElement) || option.getAttribute("role") !== "option") return;

      const optionTop = option.offsetTop;
      const optionBottom = optionTop + option.offsetHeight;
      if (optionTop < list.scrollTop) {
        list.scrollTop = optionTop;
      } else if (optionBottom > list.scrollTop + list.clientHeight) {
        list.scrollTop = optionBottom - list.clientHeight;
      }
    }, [activeIndex, open, query]);

    function handleOpenChange(nextOpen: boolean) {
      setOpen(nextOpen);
      if (nextOpen) {
        tabbingOut.current = false;
        setQuery("");
        setActiveIndex(Math.max(
          0,
          options.findIndex((option) => option.value === value),
        ));
      } else {
        onBlur?.();
      }
    }

    function selectOption(option: SelectOption) {
      onChange(option.value);
      handleOpenChange(false);
    }
    function handleOptionKeyDown(event: React.KeyboardEvent) {
      if (event.defaultPrevented || event.nativeEvent.isComposing) return;
      if (event.key === "Tab" && drawerContainer) {
        // Resume native tab order at the field instead of looping inside the popup.
        tabbingOut.current = true;
        handleOpenChange(false);
        event.currentTarget.ownerDocument.getElementById(fieldId)?.focus({ preventScroll: true });
        return;
      }
      if (
        event.target === searchRef.current && query &&
        (event.key === "Home" || event.key === "End")
      ) return;

      if (["ArrowDown", "ArrowUp", "Enter", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        setKeyboardHighlight(true);
      }
      if (event.key === "ArrowDown") {
        setActiveIndex((index) => Math.max(0, Math.min(index + 1, filtered.length - 1)));
      }
      if (event.key === "ArrowUp") {
        setActiveIndex((index) => Math.max(0, index - 1));
      }
      if (event.key === "Home") setActiveIndex(0);
      if (event.key === "End") {
        setActiveIndex(Math.max(0, filtered.length - 1));
      }
      if (event.key === "Enter" && filtered[activeIndex]) {
        selectOption(filtered[activeIndex]);
      }
    }

    return (
      <div className="min-w-0 space-y-1.5">
        <label
          className={hideLabel ? "sr-only" : "block text-xs font-semibold uppercase text-foreground"}
          htmlFor={fieldId}
        >
          {label}
          {required ? <span className="ml-1 text-error">*</span> : null}
        </label>
        <Popover.Root modal={modal && !drawerContainer} onOpenChange={handleOpenChange} open={open}>
          <Popover.Trigger asChild>
            <button
              aria-controls={open ? listId : undefined}
              aria-describedby={error ? `${fieldId}-error` : undefined}
              aria-expanded={open}
              aria-haspopup="listbox"
              aria-invalid={Boolean(error)}
              aria-required={required}
              className={cn(
                "group flex h-11 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded border border-input bg-background px-3 text-left text-base text-foreground outline-none transition-colors hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-primary/30 data-[state=open]:border-primary disabled:cursor-not-allowed disabled:opacity-60 md:h-10 md:text-sm",
                !selectedOption && "text-muted-foreground",
                error && "border-error",
              )}
              disabled={disabled}
              id={fieldId}
              onBlur={() => {
                if (!open) onBlur?.();
              }}
              onKeyDown={(event) => {
                openedByTouch.current = false;
                setKeyboardHighlight(true);
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  handleOpenChange(true);
                }
              }}
              onPointerDown={(event) => {
                openedByTouch.current = event.pointerType === "touch";
                setKeyboardHighlight(false);
              }}
              ref={ref}
              role="combobox"
              type="button"
            >
              <span className="truncate">{selectedOption?.label ?? resolvedPlaceholder}</span>
              <ChevronDown
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none"
              />
            </button>
          </Popover.Trigger>
          <Popover.Portal container={drawerContainer}>
            <Popover.Content
              align="start"
              aria-label={tForms("selectAriaLabel", {
                label: label.toLocaleLowerCase(intlLocale),
              })}
              className="z-50 flex max-h-[var(--radix-popover-content-available-height)] w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-lg border border-border bg-background shadow-lg"
              collisionBoundary={drawerContainer}
              collisionPadding={8}
              hideWhenDetached
              onCloseAutoFocus={(event) => {
                if (tabbingOut.current) event.preventDefault();
              }}
              onOpenAutoFocus={(event) => {
                event.preventDefault();
                const focusTarget = searchable && !(drawerContainer && openedByTouch.current)
                  ? searchRef.current
                  : listRef.current;
                focusTarget?.focus({ preventScroll: true });
              }}
              sideOffset={5}
            >
              {searchable ? (
                <div className="relative shrink-0 border-b border-border p-2">
                  <Search
                    aria-hidden="true"
                    className="absolute left-5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    aria-activedescendant={
                      filtered[activeIndex] ? `${listId}-${activeIndex}` : undefined
                    }
                    aria-autocomplete="list"
                    aria-controls={listId}
                    aria-expanded={open}
                    aria-label={tForms("searchAriaLabel", {
                      label: label.toLocaleLowerCase(intlLocale),
                    })}
                    autoComplete="off"
                    className="pl-9"
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setActiveIndex(0);
                      setKeyboardHighlight(true);
                    }}
                    onKeyDown={handleOptionKeyDown}
                    placeholder={tForms("searchInputPlaceholder")}
                    ref={searchRef}
                    role="combobox"
                    value={query}
                  />
                </div>
              ) : null}
              <div
                aria-activedescendant={
                  filtered[activeIndex] ? `${listId}-${activeIndex}` : undefined
                }
                aria-label={label}
                className="relative max-h-64 min-h-0 overflow-y-auto overscroll-contain p-1 outline-none"
                id={listId}
                onKeyDown={handleOptionKeyDown}
                onPointerMove={() => setKeyboardHighlight(false)}
                ref={listRef}
                role="listbox"
                tabIndex={searchable ? -1 : 0}
              >
                {filtered.length ? filtered.map((option, index) => (
                  <button
                    aria-selected={option.value === value}
                    className={cn(
                      "flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm text-foreground hover:bg-hover-accent hover:text-hover-accent-foreground md:min-h-9",
                      option.value === value && "font-semibold",
                      keyboardHighlight && index === activeIndex && "bg-hover-accent text-hover-accent-foreground",
                    )}
                    id={`${listId}-${index}`}
                    key={option.value}
                    onClick={() => selectOption(option)}
                    role="option"
                    tabIndex={-1}
                    type="button"
                  >
                    <span className="min-w-0 wrap-break-word">{option.label}</span>
                    {option.value === value ? (
                      <Check aria-hidden="true" className="size-4 shrink-0 text-primary" />
                    ) : null}
                  </button>
                )) : (
                  <div className="px-3 py-5 text-center text-sm text-muted-foreground" role="status">
                    {tForms("noResults")}
                  </div>
                )}
              </div>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
        {error ? (
          <p className="text-xs font-medium text-error" id={`${fieldId}-error`}>
            {error}
          </p>
        ) : null}
      </div>
    );
  },
);

SearchableSelectField.displayName = "SearchableSelectField";
