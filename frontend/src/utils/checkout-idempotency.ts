import type { BuyNowSelection, CheckoutRequest } from "@/types/checkout";
import { pickLocaleText } from "../i18n/pure.ts";

export const CHECKOUT_ATTEMPT_VERSION = 3;

export type CheckoutContext =
  | {
      kind: "buyNow";
      listingId: string;
      quantity: number;
      expectedStartDate: string;
      expectedEndDate: string;
    }
  | {
      kind: "cart";
      cartItemIds: string[];
    };

export type CheckoutAttemptReference = {
  kind: "operation" | "order";
  id: string;
};

export type CheckoutAttemptStatus =
  | "pending"
  | "in_flight"
  | "indeterminate"
  | "succeeded"
  | "failed";

export type CheckoutIdempotencyAttempt = {
  version: 3;
  id: string;
  userId: string;
  context: CheckoutContext;
  fingerprint: string;
  key: string;
  status: CheckoutAttemptStatus;
  storageKey: string;
  reference?: CheckoutAttemptReference | null;
  createdAt: string;
  updatedAt: string;
  operationId?: string | null;
};

export type LegacyCheckoutAttempt = {
  version?: 1 | 2 | undefined;
  userId?: string | undefined;
  context?: CheckoutContext | undefined;
  signature?: string;
  key?: string;
  storageKey?: string | null;
  reference?: CheckoutAttemptReference | null;
  operationId?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export const LEGACY_V1_STORAGE_KEY = "dprental:checkout:active_attempt";

export function getCheckoutStorageKey(userId?: string | null): string {
  const safeUser = userId ? encodeURIComponent(userId.trim()) : "anonymous";
  return `dprental:checkout:attempts:v3:${safeUser}`;
}

export function getLegacyV2StorageKey(userId?: string | null): string {
  const safeUser = userId ? encodeURIComponent(userId.trim()) : "anonymous";
  return `dprental:checkout:attempt:v2:${safeUser}`;
}

export function isStorageAvailable(): boolean {
  if (typeof window === "undefined" || !window.sessionStorage) return false;
  try {
    const testKey = "__indurental_storage_test__";
    window.sessionStorage.setItem(testKey, "1");
    window.sessionStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

export function assertStorageAndCryptoAvailable(): void {
  if (typeof window !== "undefined" && !isStorageAvailable()) {
    throw new Error(
      pickLocaleText(
        "Trình duyệt không hỗ trợ SessionStorage hoặc tính năng lưu trữ đã bị tắt. Không thể bảo đảm phục hồi checkout an toàn.",
        "Your browser does not support SessionStorage or storage is disabled. Safe checkout recovery cannot be guaranteed.",
      ),
    );
  }
  if (typeof crypto === "undefined" || !crypto.subtle?.digest) {
    throw new Error(
      pickLocaleText(
        "Môi trường hiện tại không hỗ trợ Web Crypto API. Không thể bảo đảm tính toàn vẹn và phục hồi checkout an toàn.",
        "The current environment does not support the Web Crypto API. Checkout integrity and safe recovery cannot be guaranteed.",
      ),
    );
  }
}

/**
 * Builds a deterministic canonical representation of the request fields affecting checkout idempotency.
 * Note: Sensitive details like raw bank account numbers, customer names, or delivery notes are only
 * included in this transient representation for hashing and are NEVER saved in persistent storage.
 */
export function getCanonicalRequestString(
  request?: CheckoutRequest | null,
): string {
  if (!request) return "";
  const canonical = {
    buyNow: request.buyNow
      ? {
          from: request.buyNow.expectedStartDate,
          listingId: request.buyNow.equipmentListingId,
          qty: request.buyNow.quantity,
          to: request.buyNow.expectedEndDate,
        }
      : null,
    cartItemIds: request.cartItemIds ? [...request.cartItemIds].sort() : null,
    deliveryMethod: request.deliveryMethod ?? "Delivery",
    returnMethod:
      request.returnMethod ??
      (request.deliveryMethod === "Pickup" ? "Pickup" : "Return"),
    addressId:
      request.deliveryMethod === "Delivery" ? (request.addressId ?? "") : null,
    delivery:
      request.deliveryMethod === "Pickup"
        ? {
            name: request.delivery?.recipientName?.trim() ?? "",
            phone: request.delivery?.recipientPhone?.trim() ?? "",
          }
        : null,
    deliveryNote: request.deliveryNote?.trim() ?? "",
    bankAccountId:
      request.refundAccountId ??
      request.refundAccount?.accountNumber ??
      "",
    expectedTotalAmount: request.expectedTotalAmount ?? 0,
    termsAccepted: Boolean(request.termsAccepted),
    termsVersion: request.termsVersion ?? "",
  };
  return JSON.stringify(canonical);
}

/**
 * Computes a secure SHA-256 fingerprint hex digest of the canonical request.
 * Only the resulting hash is persisted in storage, ensuring zero leakage of PII or bank numbers.
 */
export async function computeCheckoutFingerprint(
  request?: CheckoutRequest | null,
): Promise<string> {
  if (!request) return "";
  assertStorageAndCryptoAvailable();

  const canonical = getCanonicalRequestString(request);
  const encoder = new TextEncoder();
  const data = encoder.encode(canonical);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function extractCheckoutContext(
  request?: CheckoutRequest | null,
  fallback?: {
    selection?: BuyNowSelection | null;
    cartItems?: { cartItemId: string }[] | null;
  },
): CheckoutContext {
  if (request?.buyNow) {
    return {
      kind: "buyNow",
      listingId: request.buyNow.equipmentListingId,
      quantity: request.buyNow.quantity,
      expectedStartDate: request.buyNow.expectedStartDate,
      expectedEndDate: request.buyNow.expectedEndDate,
    };
  }
  if (request?.cartItemIds && request.cartItemIds.length > 0) {
    return {
      kind: "cart",
      cartItemIds: [...request.cartItemIds].sort(),
    };
  }
  if (fallback?.selection) {
    return {
      kind: "buyNow",
      listingId: fallback.selection.equipmentListingId,
      quantity: fallback.selection.quantity,
      expectedStartDate: fallback.selection.expectedStartDate,
      expectedEndDate: fallback.selection.expectedEndDate,
    };
  }
  if (fallback?.cartItems && fallback.cartItems.length > 0) {
    return {
      kind: "cart",
      cartItemIds: fallback.cartItems.map((i) => i.cartItemId).sort(),
    };
  }
  return {
    kind: "cart",
    cartItemIds: [],
  };
}

export function areCheckoutContextsEqual(
  a?: CheckoutContext | null,
  b?: CheckoutContext | null,
): boolean {
  if (!a || !b) return false;
  if (a.kind !== b.kind) return false;
  if (a.kind === "buyNow" && b.kind === "buyNow") {
    return (
      a.listingId === b.listingId &&
      a.quantity === b.quantity &&
      a.expectedStartDate === b.expectedStartDate &&
      a.expectedEndDate === b.expectedEndDate
    );
  }
  if (a.kind === "cart" && b.kind === "cart") {
    if (a.cartItemIds.length !== b.cartItemIds.length) return false;
    return a.cartItemIds.every((id, idx) => id === b.cartItemIds[idx]);
  }
  return false;
}

/**
 * Retrieves the full collection of attempts for a user.
 */
export function getStoredCheckoutAttempts(
  userId?: string | null,
): CheckoutIdempotencyAttempt[] {
  if (typeof window === "undefined" || !window.sessionStorage || !userId) return [];
  const storageKey = getCheckoutStorageKey(userId);
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter(
      (item): item is CheckoutIdempotencyAttempt =>
        item &&
        item.version === 3 &&
        item.userId === userId &&
        typeof item.key === "string" &&
        Boolean(item.context),
    );
  } catch {
    return [];
  }
}

/**
 * Saves or updates an attempt within the user's attempt list.
 */
export function saveStoredCheckoutAttempt(
  userId: string,
  attempt: CheckoutIdempotencyAttempt,
): void {
  if (typeof window === "undefined" || !window.sessionStorage || !userId) return;
  assertStorageAndCryptoAvailable();
  const storageKey = getCheckoutStorageKey(userId);
  const attempts = getStoredCheckoutAttempts(userId);
  const existingIndex = attempts.findIndex(
    (a) =>
      a.id === attempt.id ||
      a.key === attempt.key ||
      areCheckoutContextsEqual(a.context, attempt.context),
  );

  if (existingIndex >= 0) {
    attempts[existingIndex] = attempt;
  } else {
    attempts.push(attempt);
  }

  sessionStorage.setItem(storageKey, JSON.stringify(attempts));
}

/**
 * Finds the attempt matching a specific checkout context for this user.
 */
export function getStoredCheckoutAttempt(
  userId?: string | null,
  expectedContext?: CheckoutContext | null,
): CheckoutIdempotencyAttempt | null {
  if (!userId) return null;
  const attempts = getStoredCheckoutAttempts(userId);
  if (!expectedContext) {
    return attempts[0] ?? null;
  }
  return (
    attempts.find((a) => areCheckoutContextsEqual(a.context, expectedContext)) ??
    null
  );
}

/**
 * Returns any active or pending attempt for a DIFFERENT context than currentContext.
 */
export function getPendingAttemptForDifferentContext(
  userId?: string | null,
  currentContext?: CheckoutContext | null,
): CheckoutIdempotencyAttempt | null {
  if (!userId) return null;
  const attempts = getStoredCheckoutAttempts(userId);
  return (
    attempts.find((a) => {
      const isDifferentContext =
        !currentContext || !areCheckoutContextsEqual(a.context, currentContext);
      const isPending =
        a.status === "in_flight" ||
        a.status === "indeterminate" ||
        Boolean(a.reference?.id);
      return isDifferentContext && isPending;
    }) ?? null
  );
}

/**
 * Returns all active or pending attempts for different contexts.
 */
export function getAllPendingAttemptsForUser(
  userId?: string | null,
  currentContext?: CheckoutContext | null,
): CheckoutIdempotencyAttempt[] {
  if (!userId) return [];
  const attempts = getStoredCheckoutAttempts(userId);
  return attempts.filter((a) => {
    const isDifferentContext =
      !currentContext || !areCheckoutContextsEqual(a.context, currentContext);
    const isPending =
      a.status === "in_flight" ||
      a.status === "indeterminate" ||
      Boolean(a.reference?.id);
    return isDifferentContext && isPending;
  });
}

const getCheckoutConflictMessage = () =>
  pickLocaleText(
    "Lần gửi đơn trước chưa rõ kết quả và nội dung yêu cầu đã thay đổi. Vui lòng đối soát đơn hàng trước khi gửi yêu cầu mới.",
    "The previous order submission has an unknown outcome and the request content has changed. Please reconcile your order before submitting a new request.",
  );

export class CheckoutIndeterminateConflictError extends Error {
  readonly existingAttempt?: CheckoutIdempotencyAttempt;

  constructor(
    message = getCheckoutConflictMessage(),
    existingAttempt?: CheckoutIdempotencyAttempt,
  ) {
    super(message);
    this.name = "CheckoutIndeterminateConflictError";
    this.existingAttempt = existingAttempt;
  }
}

/**
 * Generates or recovers the idempotency attempt and key for a checkout request.
 * - If an existing attempt is in flight or indeterminate with identical request fingerprint,
 *   preserves the existing key for safe reconciliation/retry.
 * - If request has changed while the previous attempt is still in flight / indeterminate,
 *   rejects with CheckoutIndeterminateConflictError to prevent duplicate orders.
 */
export async function getCheckoutIdempotencyKey(
  userIdOrRequest: string | CheckoutRequest | null | undefined,
  requestOrPrevious?: CheckoutRequest | CheckoutIdempotencyAttempt | null,
  previousOrFallback?:
    | CheckoutIdempotencyAttempt
    | {
        selection?: BuyNowSelection | null;
        cartItems?: { cartItemId: string }[] | null;
      }
    | null,
  contextFallback?: {
    selection?: BuyNowSelection | null;
    cartItems?: { cartItemId: string }[] | null;
  },
): Promise<CheckoutIdempotencyAttempt> {
  let userId: string;
  let request: CheckoutRequest | null | undefined;
  let previous: CheckoutIdempotencyAttempt | null | undefined;
  let fallback = contextFallback;

  if (typeof userIdOrRequest === "string") {
    userId = userIdOrRequest;
    request = requestOrPrevious as CheckoutRequest | null | undefined;
    previous =
      previousOrFallback && "key" in previousOrFallback
        ? (previousOrFallback as CheckoutIdempotencyAttempt)
        : null;
    if (previousOrFallback && !("key" in previousOrFallback)) {
      fallback = previousOrFallback;
    }
  } else {
    userId = "anonymous";
    request = userIdOrRequest;
    previous =
      requestOrPrevious && "key" in requestOrPrevious
        ? (requestOrPrevious as CheckoutIdempotencyAttempt)
        : null;
  }

  assertStorageAndCryptoAvailable();

  const context = extractCheckoutContext(request, fallback);
  const fingerprint = await computeCheckoutFingerprint(request);
  const storageKey = getCheckoutStorageKey(userId);
  const now = new Date().toISOString();

  // 1. Try recovering from storage for this specific user & context
  const stored = getStoredCheckoutAttempt(userId, context);
  if (stored) {
    // If an operation is already accepted by the server, keep it
    if (stored.reference?.kind === "operation") {
      return stored;
    }

    // If indeterminate or in flight:
    if (stored.status === "in_flight" || stored.status === "indeterminate") {
      if (stored.fingerprint === fingerprint) {
        return stored;
      }
      // Content changed while previous attempt was in flight or indeterminate!
      throw new CheckoutIndeterminateConflictError(
        getCheckoutConflictMessage(),
        stored,
      );
    }

    // If unchanged and pending
    if (stored.fingerprint === fingerprint && stored.key) {
      return stored;
    }
  }

  // 2. Check in-memory attempt if matching
  if (
    previous &&
    previous.userId === userId &&
    areCheckoutContextsEqual(previous.context, context)
  ) {
    if (previous.reference?.kind === "operation") {
      return previous;
    }
    if (
      previous.status === "in_flight" ||
      previous.status === "indeterminate"
    ) {
      if (previous.fingerprint === fingerprint) {
        return previous;
      }
      throw new CheckoutIndeterminateConflictError(
        getCheckoutConflictMessage(),
        previous,
      );
    }
    if (previous.fingerprint === fingerprint && previous.key) {
      return previous;
    }
  }

  // 3. Generate a fresh attempt with a unique attempt ID and idempotency key
  const attemptId = crypto.randomUUID();
  const key = crypto.randomUUID();
  const attempt: CheckoutIdempotencyAttempt = {
    version: 3,
    id: attemptId,
    userId,
    context,
    fingerprint,
    key,
    status: "pending",
    storageKey,
    reference: null,
    createdAt: now,
    updatedAt: now,
    operationId: null,
  };

  saveStoredCheckoutAttempt(userId, attempt);
  return attempt;
}

/**
 * Updates the status of an attempt to in_flight before firing the submission.
 */
export function markCheckoutAttemptInFlight(
  userId: string,
  keyOrId: string,
): void {
  if (typeof window === "undefined" || !window.sessionStorage || !userId) return;
  const attempts = getStoredCheckoutAttempts(userId);
  const attempt = attempts.find((a) => a.id === keyOrId || a.key === keyOrId);
  if (attempt) {
    attempt.status = "in_flight";
    attempt.updatedAt = new Date().toISOString();
    saveStoredCheckoutAttempt(userId, attempt);
  }
}

/**
 * Updates the status of an attempt to indeterminate when the network fails
 * or connection drops after submitting, preserving the key for reconciliation.
 */
export function markCheckoutAttemptIndeterminate(
  userId: string,
  keyOrId: string,
): void {
  if (typeof window === "undefined" || !window.sessionStorage || !userId) return;
  const attempts = getStoredCheckoutAttempts(userId);
  const attempt = attempts.find((a) => a.id === keyOrId || a.key === keyOrId);
  if (attempt) {
    attempt.status = "indeterminate";
    attempt.updatedAt = new Date().toISOString();
    saveStoredCheckoutAttempt(userId, attempt);
  }
}

/**
 * Records an operation or order reference on the matching attempt.
 */
export function rememberCheckoutAttempt(
  userId: string,
  kindOrRef: "operation" | "order" | CheckoutAttemptReference,
  idOrKey?: string | null,
  expectedKey?: string | null,
) {
  if (typeof window === "undefined" || !window.sessionStorage || !userId) return;
  const attempts = getStoredCheckoutAttempts(userId);
  const expKey = typeof kindOrRef === "object" ? idOrKey : expectedKey;
  const ref: CheckoutAttemptReference =
    typeof kindOrRef === "object"
      ? kindOrRef
      : { kind: kindOrRef, id: idOrKey! };

  const attempt = expKey
    ? attempts.find((a) => a.key === expKey || a.id === expKey)
    : attempts[0];

  if (!attempt) return;

  attempt.reference = ref;
  attempt.operationId = ref.kind === "operation" ? ref.id : null;
  attempt.status = ref.kind === "operation" ? "in_flight" : "succeeded";
  attempt.updatedAt = new Date().toISOString();

  saveStoredCheckoutAttempt(userId, attempt);
}

/**
 * Clears ONLY the specific matching attempt from storage, preserving all other contexts.
 */
export function clearCheckoutAttempt(
  userId?: string | null,
  expectedKeyOrRefId?: string | null,
) {
  if (typeof window === "undefined" || !window.sessionStorage || !userId) return;
  const storageKey = getCheckoutStorageKey(userId);
  try {
    if (!expectedKeyOrRefId) {
      sessionStorage.removeItem(storageKey);
      return;
    }
    const attempts = getStoredCheckoutAttempts(userId);
    const filtered = attempts.filter(
      (a) =>
        a.id !== expectedKeyOrRefId &&
        a.key !== expectedKeyOrRefId &&
        a.reference?.id !== expectedKeyOrRefId &&
        a.operationId !== expectedKeyOrRefId,
    );
    if (filtered.length === 0) {
      sessionStorage.removeItem(storageKey);
    } else {
      sessionStorage.setItem(storageKey, JSON.stringify(filtered));
    }
  } catch {}
}

/**
 * Legacy V1 reader (unscoped key: dprental:checkout:active_attempt)
 */
export function getLegacyV1CheckoutAttempt(): LegacyCheckoutAttempt | null {
  if (typeof window === "undefined" || !window.sessionStorage) return null;
  try {
    const raw = sessionStorage.getItem(LEGACY_V1_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && typeof parsed.key === "string") {
      return parsed as LegacyCheckoutAttempt;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearLegacyV1CheckoutAttempt() {
  if (typeof window !== "undefined" && window.sessionStorage) {
    try {
      sessionStorage.removeItem(LEGACY_V1_STORAGE_KEY);
    } catch {}
  }
}

// Backwards compatibility aliases
export const getLegacyCheckoutAttempt = getLegacyV1CheckoutAttempt;
export const clearLegacyCheckoutAttempt = clearLegacyV1CheckoutAttempt;
export const LEGACY_STORAGE_KEY = LEGACY_V1_STORAGE_KEY;

/**
 * Centralized, atomic migration helper that migrates both legacy v1 and v2 records into v3.
 * - V2 records with matching userId are converted to v3, verified by reading back, and only
 *   then deleted from the legacy v2 storage.
 * - V1 records (without userId) are NEVER automatically claimed. If a server checker is supplied,
 *   it verifies ownership first before claiming. If unverified, the record is kept intact.
 */
export async function migrateLegacyCheckoutData(
  currentUserId: string,
  apiCheckers?: {
    checkOperation?: (
      opId: string,
    ) => Promise<{ operationId?: string | null } | null>;
    checkOrder?: (
      orderId: string,
    ) => Promise<{ orderId?: string | null } | null>;
  },
): Promise<{
  migratedV2: boolean;
  unresolvedV1Attempt: LegacyCheckoutAttempt | null;
  migratedV1Attempt: CheckoutIdempotencyAttempt | null;
}> {
  if (typeof window === "undefined" || !window.sessionStorage || !currentUserId) {
    return {
      migratedV2: false,
      unresolvedV1Attempt: null,
      migratedV1Attempt: null,
    };
  }

  let migratedV2 = false;

  // 1. Migrate V2 (single attempt per user) -> V3 (multi-attempt array)
  const v2Key = getLegacyV2StorageKey(currentUserId);
  try {
    const v2Raw = sessionStorage.getItem(v2Key);
    if (v2Raw) {
      const v2Parsed = JSON.parse(v2Raw) as LegacyCheckoutAttempt;
      if (
        v2Parsed &&
        v2Parsed.userId === currentUserId &&
        v2Parsed.key &&
        v2Parsed.context
      ) {
        // Convert to V3 attempt without carrying cleartext signature
        const v3Attempt: CheckoutIdempotencyAttempt = {
          version: 3,
          id: v2Parsed.key,
          userId: currentUserId,
          context: v2Parsed.context,
          fingerprint: "", // Clean hash; do not store old raw signature
          key: v2Parsed.key,
          status: v2Parsed.reference?.id ? "in_flight" : "indeterminate",
          storageKey: getCheckoutStorageKey(currentUserId),
          reference:
            v2Parsed.reference ??
            (v2Parsed.operationId
              ? { kind: "operation", id: v2Parsed.operationId }
              : null),
          createdAt: v2Parsed.createdAt ?? new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          operationId:
            v2Parsed.operationId ??
            (v2Parsed.reference?.kind === "operation"
              ? v2Parsed.reference.id
              : null),
        };

        // Write to V3
        saveStoredCheckoutAttempt(currentUserId, v3Attempt);

        // Verify read back atomically before deleting legacy v2 key
        const readBack = getStoredCheckoutAttempt(currentUserId, v3Attempt.context);
        if (readBack && readBack.key === v3Attempt.key) {
          sessionStorage.removeItem(v2Key);
          migratedV2 = true;
        }
      }
    }
  } catch {}

  // 2. Migrate V1 (global unscoped key)
  let unresolvedV1Attempt: LegacyCheckoutAttempt | null = null;
  let migratedV1Attempt: CheckoutIdempotencyAttempt | null = null;

  const v1Attempt = getLegacyV1CheckoutAttempt();
  if (v1Attempt) {
    const refId = v1Attempt.operationId ?? v1Attempt.key;
    if (refId && apiCheckers) {
      let verifiedKind: "operation" | "order" | null = null;
      let verifiedId = refId;

      if (apiCheckers.checkOperation) {
        try {
          const op = await apiCheckers.checkOperation(refId);
          if (op && op.operationId) {
            verifiedKind = "operation";
            verifiedId = op.operationId;
          }
        } catch {}
      }

      if (!verifiedKind && apiCheckers.checkOrder) {
        try {
          const ord = await apiCheckers.checkOrder(refId);
          if (ord && ord.orderId) {
            verifiedKind = "order";
            verifiedId = ord.orderId;
          }
        } catch {}
      }

      if (verifiedKind) {
        // Ownership verified by server! Migrate to current user
        const v3Attempt: CheckoutIdempotencyAttempt = {
          version: 3,
          id: v1Attempt.key ?? crypto.randomUUID(),
          userId: currentUserId,
          context: { kind: "cart", cartItemIds: [] },
          fingerprint: "",
          key: v1Attempt.key ?? crypto.randomUUID(),
          status: verifiedKind === "operation" ? "in_flight" : "succeeded",
          storageKey: getCheckoutStorageKey(currentUserId),
          reference: { kind: verifiedKind, id: verifiedId },
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          operationId: verifiedKind === "operation" ? verifiedId : null,
        };

        saveStoredCheckoutAttempt(currentUserId, v3Attempt);
        const readBack = getStoredCheckoutAttempts(currentUserId).find(
          (a) => a.id === v3Attempt.id,
        );
        if (readBack) {
          clearLegacyV1CheckoutAttempt();
          migratedV1Attempt = v3Attempt;
        } else {
          unresolvedV1Attempt = v1Attempt;
        }
      } else {
        // Could not verify ownership with current user: keep V1 intact
        unresolvedV1Attempt = v1Attempt;
      }
    } else {
      unresolvedV1Attempt = v1Attempt;
    }
  }

  return {
    migratedV2,
    unresolvedV1Attempt,
    migratedV1Attempt,
  };
}
