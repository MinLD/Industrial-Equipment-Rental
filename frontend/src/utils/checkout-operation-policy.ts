import { ApiError } from "../services/api-error.ts";
import type { CheckoutOperation } from "@/types/checkout";

export const CHECKOUT_POLL_INTERVAL_MS = 2_000;
export const MAX_TRANSIENT_POLL_ERRORS = 5;

export function normalizedOperationStatus(
  status: string | null | undefined,
): string {
  return status?.toUpperCase().replaceAll("-", "_") ?? "";
}

export function isCheckoutOperationTerminalFailure(
  status: string | null | undefined,
): boolean {
  const norm = normalizedOperationStatus(status);
  return (
    norm === "FAILED" ||
    norm === "REJECTED" ||
    norm === "CANCELLED" ||
    norm === "TIMEDOUT" ||
    norm === "TIMED_OUT"
  );
}

export function isCheckoutOperationTerminal(
  status: string | null | undefined,
): boolean {
  const norm = normalizedOperationStatus(status);
  return (
    isCheckoutOperationTerminalFailure(status) ||
    norm === "SUCCEEDED"
  );
}

export function shouldStopPolling(params: {
  operation?: CheckoutOperation | null;
  error?: unknown;
  failureCount?: number;
}): boolean {
  const { operation, error, failureCount = 0 } = params;

  // 1. Terminal HTTP client errors: 401, 403, 404 should never poll automatically
  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403 || error.status === 404) {
      return true;
    }
  }

  // 2. Budget exceeded for transient errors (network errors, 5xx)
  if (error && failureCount >= MAX_TRANSIENT_POLL_ERRORS) {
    return true;
  }

  // 3. Operation reached terminal failure state
  if (operation) {
    if (isCheckoutOperationTerminalFailure(operation.status)) {
      return true;
    }

    // 4. Operation succeeded with order ID stops polling, regardless of readyForPayment
    if (
      normalizedOperationStatus(operation.status) === "SUCCEEDED" &&
      Boolean(operation.orderId)
    ) {
      return true;
    }
  }

  return false;
}

export function getCheckoutOperationRefetchInterval(query: {
  state: {
    data?: CheckoutOperation | null;
    error?: unknown;
    errorUpdateCount?: number;
    status?: string;
  };
}): number | false {
  const operation = query.state.data;
  const error = query.state.error;
  const failureCount = query.state.errorUpdateCount ?? 0;

  if (shouldStopPolling({ operation, error, failureCount })) {
    return false;
  }

  return CHECKOUT_POLL_INTERVAL_MS;
}

export function getCheckoutOperationRetry(
  failureCount: number,
  error: unknown,
): boolean {
  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403 || error.status === 404) {
      return false;
    }
  }
  return failureCount < MAX_TRANSIENT_POLL_ERRORS;
}

export function getCheckoutOperationRetryDelay(attemptIndex: number): number {
  return Math.min(1000 * 2 ** attemptIndex, 10000);
}
