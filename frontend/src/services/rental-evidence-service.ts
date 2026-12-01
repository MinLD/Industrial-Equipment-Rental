import { z } from "zod";
import { API_ENDPOINTS } from "../config/api-endpoints.ts";
import { pickLocaleText } from "../i18n/pure.ts";
import { ApiError } from "./api-error.ts";
import { authApiClientJson } from "./api-client.ts";
import { supplierUnitDetailSchema } from "../lib/validations/supplier-orders.ts";

const evidenceAccessSchema = z.object({
  mediaId: z.uuid(),
  url: z.url().refine((url) => /^https?:\/\//i.test(url)),
  expiresAtUtc: z.iso.datetime({ offset: true }),
});

const evidenceResultSchema = z.union([
  evidenceAccessSchema,
  z.object({ mediaId: z.uuid(), status: z.number().int().min(400).max(599), code: z.string() }),
]);

export type RentalEvidenceResult = z.infer<typeof evidenceResultSchema>;
export const rentalEvidenceBatchSize = 20;

export async function getRentalEvidenceAccess(itemId: string, mediaIds: string[], signal: AbortSignal) {
  const results = z.array(evidenceResultSchema).parse(await authApiClientJson<unknown>(
    API_ENDPOINTS.backend.rental.itemEvidenceAccess(itemId),
    {
      method: "POST",
      json: { mediaIds },
      cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
    },
  ));
  const returned = new Set(results.map((entry) => entry.mediaId));
  if (results.length !== mediaIds.length || mediaIds.some((id) => !returned.has(id)) ||
      results.some((entry) => "expiresAtUtc" in entry && Date.parse(entry.expiresAtUtc) <= Date.now())) {
    throw new Error(pickLocaleText("Link ảnh không hợp lệ hoặc đã hết hạn.", "Image link is invalid or has expired."));
  }
  return results;
}

function isTransient(status: number) {
  return status === 408 || status >= 500;
}

async function fetchEvidenceBatch(itemId: string, mediaIds: string[], signal: AbortSignal) {
  try {
    return await getRentalEvidenceAccess(itemId, mediaIds, signal);
  } catch (error) {
    if (signal.aborted) return [];
    const status = error instanceof ApiError ? error.status
      : error instanceof TypeError || (error instanceof DOMException && error.name === "TimeoutError") ? 503 : 422;
    return mediaIds.map((mediaId) => ({ mediaId, status, code: "Media.EvidenceAccessFailed" }));
  }
}

export async function loadRentalEvidenceAccess(
  itemId: string, mediaIds: string[], signal: AbortSignal, onResults: (results: RentalEvidenceResult[]) => void,
) {
  for (let offset = 0; offset < mediaIds.length; offset += rentalEvidenceBatchSize) {
    if (signal.aborted) return;
    const batch = mediaIds.slice(offset, offset + rentalEvidenceBatchSize);
    const results = await fetchEvidenceBatch(itemId, batch, signal);
    const retry = results.flatMap((entry) => "status" in entry && isTransient(entry.status) ? [entry.mediaId] : []);
    const retrySet = new Set(retry);
    if (signal.aborted) return;
    onResults(results.filter((entry) => !retrySet.has(entry.mediaId)));
    if (retry.length > 0) {
      const retried = await fetchEvidenceBatch(itemId, retry, signal);
      if (signal.aborted) return;
      onResults(retried);
    }
  }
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
