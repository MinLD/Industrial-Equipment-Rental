import { EquipmentTimeline } from "@/components/own/products/calendar-timeline/equipment-timeline";
import { QueryProvider } from "@/providers/query-provider";
import { listActiveCatalogCategoriesAction } from "@/services/actions/catalog-actions";
import { getOwnerCalendar } from "@/services/queries/owner-calendar-queries";
import { getTodayDate } from "@/utils/calendar";
import { initialOwnerCalendarQuery } from "@/utils/owner-calendar";

export default async function OwnProductsCalendarPage({
  searchParams,
}: PageProps<"/own/products/calendar">) {
  const search = await searchParams;
  const listingId =
    typeof search.productId === "string"
      ? search.productId
      : typeof search.listingId === "string"
        ? search.listingId
        : undefined;
  const today = getTodayDate();
  const params = initialOwnerCalendarQuery(today, listingId);
  const categories = listActiveCatalogCategoriesAction().then((response) =>
    response.success ? response.data.map(({ id, name }) => ({ id, name })) : [],
  );
  const calendar = await getOwnerCalendar(params);
  return (
    <QueryProvider>
      <EquipmentTimeline
        initialToday={today}
        initialParams={params}
        initialResult={calendar}
        categories={categories}
      />
    </QueryProvider>
  );
}
