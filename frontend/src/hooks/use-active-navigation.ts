"use client";

import { useEffect, useRef } from "react";

/** Reveal the current link in a horizontal menu without moving the page vertically. */
export function useActiveNavigation(activeKey: string) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const navigation = ref.current;
    const link = navigation?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!navigation || !link) return;
    const reveal = () => {
      if (navigation.scrollWidth <= navigation.clientWidth) return;
      const menuBounds = navigation.getBoundingClientRect();
      const linkBounds = link.getBoundingClientRect();
      if (linkBounds.left < menuBounds.left) {
        navigation.scrollLeft += linkBounds.left - menuBounds.left;
      } else if (linkBounds.right > menuBounds.right) {
        navigation.scrollLeft += linkBounds.right - menuBounds.right;
      }
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(navigation);
    observer.observe(link);
    return () => observer.disconnect();
  }, [activeKey]);

  return ref;
}
