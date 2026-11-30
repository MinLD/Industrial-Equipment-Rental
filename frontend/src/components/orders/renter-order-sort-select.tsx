"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { OrderSortSelect } from "@/components/orders/order-sort-select";
import type { RentalSort } from "@/lib/validations/rental-sort";

export function RenterOrderSortSelect({ value }: { value: RentalSort }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  return (
    <OrderSortSelect
      onValueChange={(sort) => {
        const query = new URLSearchParams(searchParams.toString());
        query.set("sort", sort);
        query.set("page", "1");
        router.push(`${pathname}?${query}`, { scroll: false });
      }}
      value={value}
    />
  );
}
