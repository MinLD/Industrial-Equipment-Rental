import { z } from "zod";
import { API_ENDPOINTS } from "../config/api-endpoints.ts";
import { pickLocaleText } from "../i18n/pure.ts";
import { authApiClientJson } from "./api-client.ts";
import { supplierUnitDetailSchema } from "../lib/validations/supplier-orders.ts";

const evidenceAccessSchema = z.object({
  mediaId: z.uuid(),
  url: z.url().refine((url) => /^https?:\/\//i.test(url)),
  expiresAtUtc: z.iso.datetime({ offset: true }),
});

export async function getRentalEvidenceAccess(itemId: string, mediaId: string, signal?: AbortSignal) {
  const response = evidenceAccessSchema.parse(await authApiClientJson<unknown>(
    API_ENDPOINTS.backend.rental.itemEvidenceAccess(itemId, mediaId),
    { cache: "no-store", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000) },
  ));
  if (response.mediaId !== mediaId || Date.parse(response.expiresAtUtc) <= Date.now()) {
    throw new Error(
      pickLocaleText(
        "Link ảnh không hợp lệ hoặc đã hết hạn.",
        "Image link is invalid or has expired.",
      ),
    );
  }
  return response;
}

export async function getSupplierUnitEvidence(
  subOrderId: string, itemId: string, assignmentId: string, signal?: AbortSignal,
) {
  const detail = supplierUnitDetailSchema.parse(await authApiClientJson<unknown>(
    API_ENDPOINTS.backend.rental.supplierUnit(subOrderId, itemId, assignmentId),
    { cache: "no-store", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000) },
  ));
  if (detail.rentalItemId !== itemId || detail.unit.assignmentId !== assignmentId) {
    throw new Error(
      pickLocaleText(
        "Thông tin máy trả về không khớp.",
        "Returned equipment unit details do not match.",
      ),
    );
  }
  return detail;
}
