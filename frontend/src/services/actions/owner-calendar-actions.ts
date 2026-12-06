"use server";

import { z } from "zod";
import { API_ENDPOINTS } from "@/config/api-endpoints";
import { getServerLocale } from "@/i18n/server-locale";
import {
  ownerCalendarBlockSchema,
  ownerCalendarEntrySchema,
  updateOwnerCalendarBlockSchema,
  type OwnerCalendarQuery,
  type UpdateOwnerCalendarBlock,
} from "@/lib/validations/owner-calendar";
import { supplierOrderDetailSchema } from "@/lib/validations/supplier-orders";
import {
  assertInventoryId,
  parseInventoryRequest,
} from "@/services/inventory-validation";
import { serverApiResult } from "@/services/server-api";
import {
  getOwnerCalendar,
  getOwnerUpcoming,
  readCalendarDto,
} from "@/services/queries/owner-calendar-queries";
import { getOwnInventoryAssetCalendarAction } from "./inventory-actions";

export async function getOwnerCalendarAction(params: OwnerCalendarQuery) {
  return getOwnerCalendar(params);
}
export async function getOwnerUpcomingAction(page: number, pageSize: number) {
  return getOwnerUpcoming(page, pageSize);
}

export async function updateOwnerCalendarBlockAction(
  assetId: string,
  blockId: string,
  request: UpdateOwnerCalendarBlock,
) {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertInventoryId(assetId, locale);
    assertInventoryId(blockId, locale);
    const payload = parseInventoryRequest(
      updateOwnerCalendarBlockSchema,
      request,
      locale,
    );
    return readCalendarDto(
      API_ENDPOINTS.backend.inventory.assets.calendarBlock(assetId, blockId),
      ownerCalendarBlockSchema,
      { method: "PATCH", json: payload },
    );
  });
}

export async function getOwnerCalendarBlockAction(
  assetId: string,
  blockId: string,
) {
  const result = await getOwnInventoryAssetCalendarAction(assetId);
  if (!result.success) return result;
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    assertInventoryId(blockId, locale);
    const entry = result.data.entries.find(
      (item) =>
        item.id === blockId &&
        ["calendarblock", "block"].includes(item.type.toLowerCase()),
    );
    return entry
      ? parseInventoryRequest(
          ownerCalendarEntrySchema,
          { ...entry, type: "CalendarBlock", assetId },
          locale,
        )
      : null;
  });
}

export async function getOwnerCalendarOrderAction(subOrderId: string) {
  return serverApiResult(async () => {
    assertInventoryId(subOrderId, await getServerLocale());
    const order = await readCalendarDto(
      API_ENDPOINTS.backend.rental.supplierSubOrder(subOrderId),
      supplierOrderDetailSchema,
    );
    parseInventoryRequest(
      z.literal(subOrderId),
      order.subOrderId,
      await getServerLocale(),
    );
    return order;
  });
}
