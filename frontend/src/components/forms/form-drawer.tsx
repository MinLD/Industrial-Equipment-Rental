"use client";

import { createContext, useState, type ReactNode } from "react";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/utils/cn";

export const FormDrawerPortalContext = createContext<HTMLDivElement | null>(null);

type FormDrawerProps = {
  activeTab?: string;
  bodyClassName?: string;
  children: ReactNode;
  className?: string;
  description?: ReactNode;
  footer?: ReactNode;
  onOpenChange: (open: boolean) => void;
  onTabChange?: (value: string) => void;
  open: boolean;
  tabs?: Array<{
    label: ReactNode;
    value: string;
  }>;
  title: ReactNode;
};

export function FormDrawer({
  activeTab,
  bodyClassName,
  children,
  className,
  description,
  footer,
  onOpenChange,
  onTabChange,
  open,
  tabs,
  title,
}: FormDrawerProps) {
  const [portalContainer, setPortalContainer] = useState<HTMLDivElement | null>(null);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className={cn("w-full gap-0 overflow-clip p-0 sm:max-w-lg", className)}
        ref={setPortalContainer}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          <SheetHeader className="shrink-0 border-b border-border px-4 py-4 pr-14 sm:px-6 sm:py-5 sm:pr-14">
            <SheetTitle className="break-words">{title}</SheetTitle>
            {description ? (
              <SheetDescription asChild className="break-words">
                <div>{description}</div>
              </SheetDescription>
            ) : null}
          </SheetHeader>

          {tabs?.length ? (
            <div
              className="flex shrink-0 gap-1 overflow-x-auto px-4 pb-3 pt-4 sm:px-6"
              role="tablist"
            >
              {tabs.map((tab) => {
                const isActive = tab.value === activeTab;

                return (
                  <button
                    aria-selected={isActive}
                    className={cn(
                      "min-h-11 shrink-0 whitespace-nowrap rounded px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:min-h-9",
                      isActive
                        ? "outline outline-1 -outline-offset-1 outline-primary text-hover-accent-foreground"
                        : "text-muted-foreground hover:bg-hover-accent hover:text-hover-accent-foreground",
                    )}
                    key={tab.value}
                    onClick={() => onTabChange?.(tab.value)}
                    role="tab"
                    type="button"
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          ) : null}

          <div
            className={cn(
              "min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6",
              bodyClassName,
            )}
          >
            <FormDrawerPortalContext.Provider value={portalContainer}>
              {children}
            </FormDrawerPortalContext.Provider>
          </div>

          {footer ? (
            <SheetFooter className="shrink-0 border-t border-border px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-6">
              {footer}
            </SheetFooter>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
