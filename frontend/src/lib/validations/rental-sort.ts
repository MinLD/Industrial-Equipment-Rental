import { z } from "zod";

export const rentalSortSchema = z.enum(["NEWEST", "OLDEST"]);
export type RentalSort = z.infer<typeof rentalSortSchema>;
export const DEFAULT_RENTAL_SORT: RentalSort = "NEWEST";

export function normalizeRentalSort(value: unknown): RentalSort {
  return rentalSortSchema.safeParse(value).data ?? DEFAULT_RENTAL_SORT;
}
