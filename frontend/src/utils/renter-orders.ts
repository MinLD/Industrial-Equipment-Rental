import { DEFAULT_RENTAL_SORT, type RentalSort } from "../lib/validations/rental-sort.ts";

export function renterOrdersHref(
  status: string | null,
  refundState: string | null = null,
  page = 1,
  sort: RentalSort = DEFAULT_RENTAL_SORT,
) {
  const query = new URLSearchParams({ sort });
  if (status) query.set("status", status);
  if (refundState) query.set("refundState", refundState);
  if (page > 1) query.set("page", String(page));
  return `/orders?${query}`;
}
