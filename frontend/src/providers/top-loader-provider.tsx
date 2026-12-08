"use client";

import NextTopLoader from "nextjs-toploader";

export function TopLoaderProvider() {
  return (
    <NextTopLoader
      color="#FFD400"
      crawlSpeed={180}
      height={3}
      shadow="0 0 10px #FFD400, 0 0 5px #FFD400"
      showSpinner={false}
      zIndex={1600}
    />
  );
}
