import "server-only";
import type { z } from "zod";
import { API_ENDPOINTS } from "@/config/api-endpoints";
import { pickLocaleText } from "@/i18n/pure";
import { getServerLocale } from "@/i18n/server-locale";
import {
  ownerCalendarQuerySchema,
  ownerCalendarResponseSchema,
  ownerUpcomingSchema,
  type OwnerCalendarQuery,
} from "@/lib/validations/owner-calendar";
import { ApiError } from "@/services/api-error";
import { parseInventoryRequest } from "@/services/inventory-validation";
import { serverApiJson, serverApiResult } from "@/services/server-api";

export async function readCalendarDto<T>(
  endpoint: string,
  schema: z.ZodType<T>,
  init?: Parameters<typeof serverApiJson>[2],
) {
  const locale = await getServerLocale();
  const message = pickLocaleText(
    "Không thể tải lịch thiết bị. Vui lòng thử lại.",
    "Unable to load equipment calendar. Please try again.",
    locale,
  );
  const body = await serverApiJson<unknown>(endpoint, message, init);
  const result = schema.safeParse(body);
  if (!result.success)
    throw new ApiError(new Response(null, { status: 502 }), {
      title: "INVALID_CALENDAR_RESPONSE",
      detail: pickLocaleText(
        "Dữ liệu lịch thiết bị chưa hợp lệ. Vui lòng tải lại hoặc liên hệ quản trị viên.",
        "Equipment calendar data is invalid. Please reload or contact an administrator.",
        locale,
      ),
    });
  return result.data;
}

export async function getOwnerCalendar(query: OwnerCalendarQuery) {
  return serverApiResult(async () => {
    const params = parseInventoryRequest(
      ownerCalendarQuerySchema,
      query,
      await getServerLocale(),
    );
    const data = await readCalendarDto(
      API_ENDPOINTS.backend.inventory.ownerCalendar(params),
      ownerCalendarResponseSchema,
    );
    if (
      data.from !== params.from ||
      data.to !== params.to ||
      data.snapshotDate !== params.snapshotDate ||
      data.page !== params.page ||
      data.pageSize !== params.pageSize
    )
      throw new ApiError(new Response(null, { status: 502 }), {
        title: "CALENDAR_QUERY_MISMATCH",
        detail: pickLocaleText(
          "Dữ liệu lịch không khớp khoảng ngày hoặc trang đang xem.",
          "Calendar response does not match the requested window or page.",
          await getServerLocale(),
        ),
      });
    return data;
  });
}

export async function getOwnerUpcoming(page = 1, pageSize = 20) {
  return serverApiResult(() =>
    readCalendarDto(
      API_ENDPOINTS.backend.inventory.ownerUpcoming(page, pageSize),
      ownerUpcomingSchema,
    ),
  );
}
