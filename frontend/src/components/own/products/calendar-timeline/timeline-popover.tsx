"use client";

import {
  createContext,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

function createPopoverStore() {
  let selected: string | null = null;
  const listeners = new Set<() => void>();
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    isOpen(key: string) {
      return selected === key;
    },
    setOpen(key: string, open: boolean) {
      const next = open ? key : selected === key ? null : selected;
      if (next === selected) return;
      selected = next;
      listeners.forEach((listener) => listener());
    },
  };
}
const PopoverContext = createContext<ReturnType<
  typeof createPopoverStore
> | null>(null);

// Hover only updates the previously open bar and the next bar, not the calendar grid.
export function TimelinePopoverProvider({
  scope,
  children,
}: {
  scope: string;
  children: ReactNode;
}) {
  // Reset the selection for a new date/filter scope without remounting grid rows.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const store = useMemo(() => createPopoverStore(), [scope]);
  return <PopoverContext value={store}>{children}</PopoverContext>;
}

export function useTimelinePopover(key: string) {
  const store = useContext(PopoverContext);
  if (!store) throw new Error("TimelinePopoverProvider is required.");
  const open = useSyncExternalStore(
    store.subscribe,
    () => store.isOpen(key),
    () => false,
  );
  return { open, onOpenChange: (value: boolean) => store.setOpen(key, value) };
}
