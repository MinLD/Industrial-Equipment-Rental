"use client";

import NextTopLoader from "nextjs-toploader";

export function TopLoaderProvider() {
  return (
    <NextTopLoader
      color="#F4C430"
      crawlSpeed={180}
      height={3}
      shadow="0 0 10px #F4C430, 0 0 5px #F4C430"
      showSpinner={false}
      zIndex={1600}
    />
  );
}
