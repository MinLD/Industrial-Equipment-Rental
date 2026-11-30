"use client";

import { useQuery } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { ErrorState } from "@/components/error-state";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { getCheckoutOperation } from "@/services/checkout-service";
import { ApiError } from "@/services/api-error";
import type { CheckoutOperation } from "@/types/checkout";
import { clearCheckoutAttempt } from "@/utils/checkout-idempotency";
import {
  getCheckoutOperationRefetchInterval,
  getCheckoutOperationRetry,
  getCheckoutOperationRetryDelay,
  isCheckoutOperationTerminalFailure,
  normalizedOperationStatus,
} from "@/utils/checkout-operation-policy";

export function CheckoutPayment({
  initialOperation,
  operationId,
  userId,
}: {
  initialOperation: CheckoutOperation | null;
  operationId: string | null;
  userId?: string | null;
}) {
  const t = useTranslations("checkout.payment");
  const router = useRouter();
  const hasClearedAttemptRef = useRef(false);

  const query = useQuery({
    queryKey: ["checkout-operation", userId ?? "anonymous", operationId],
    queryFn: () => getCheckoutOperation(operationId!),
    enabled: Boolean(operationId),
    initialData: initialOperation ?? undefined,
    refetchInterval: (current) => getCheckoutOperationRefetchInterval(current),
    retry: (failureCount, error) =>
      getCheckoutOperationRetry(failureCount, error),
    retryDelay: (attemptIndex) => getCheckoutOperationRetryDelay(attemptIndex),
  });

  const operation = query.data;
  const orderId = operation?.orderId;
  const isSucceeded =
    normalizedOperationStatus(operation?.status) === "SUCCEEDED";
  const failed = isCheckoutOperationTerminalFailure(operation?.status);

  // Clear attempt and navigate when order is ready for payment
  useEffect(() => {
    if (
      orderId &&
      isSucceeded &&
      operation?.readyForPayment &&
      !hasClearedAttemptRef.current
    ) {
      hasClearedAttemptRef.current = true;
      if (userId && operationId) {
        clearCheckoutAttempt(userId, operationId);
      }
      router.replace(`/orders/${encodeURIComponent(orderId)}`);
    }
  }, [
    isSucceeded,
    operation?.readyForPayment,
    operationId,
    orderId,
    router,
    userId,
  ]);

  const isAuthOrNotFoundError =
    query.error instanceof ApiError &&
    (query.error.status === 403 || query.error.status === 404);

  return (
    <div className="flex-1 bg-[#f5f7fa] py-8">
      <Container className="max-w-3xl">
        <div className="rounded-lg border border-border bg-background p-5 shadow-sm sm:p-8">
          {isAuthOrNotFoundError ? (
            <div className="space-y-4">
              <ErrorState
                action={
                  <div className="flex flex-wrap items-center gap-3">
                    <Button onClick={() => void query.refetch()}>
                      {t("retry")}
                    </Button>
                    <Button asChild variant="secondary">
                      <Link href="/orders">{t("viewMyOrders")}</Link>
                    </Button>
                  </div>
                }
                description={t("authErrorDescription")}
                title={t("authErrorTitle")}
              />
              {operationId ? (
                <p className="text-center text-xs text-muted-foreground font-mono">
                  {t("referenceCode", { id: operationId })}
                </p>
              ) : null}
            </div>
          ) : query.isError && !operation ? (
            <div className="space-y-4">
              <ErrorState
                action={
                  <div className="flex flex-wrap items-center gap-3">
                    <Button onClick={() => void query.refetch()}>
                      {t("checkAgain")}
                    </Button>
                    <Button asChild variant="secondary">
                      <Link href="/orders">{t("viewMyOrders")}</Link>
                    </Button>
                  </div>
                }
                description={t("unknownResultDescription")}
                title={t("unknownResultTitle")}
              />
              {operationId ? (
                <p className="text-center text-xs text-muted-foreground font-mono">
                  {t("referenceCode", { id: operationId })}
                </p>
              ) : null}
            </div>
          ) : failed ? (
            <div className="space-y-4">
              <ErrorState
                action={
                  <div className="flex flex-wrap items-center gap-3">
                    <Button asChild>
                      <Link href="/orders">{t("viewMyOrders")}</Link>
                    </Button>
                    <Button asChild variant="secondary">
                      <Link href="/search">{t("findOtherEquipment")}</Link>
                    </Button>
                  </div>
                }
                description={
                  operation?.errorMessage || t("failedDefaultDescription")
                }
                title={t("failedTitle")}
              />
              {operationId ? (
                <p className="text-center text-xs text-muted-foreground font-mono">
                  {t("operationCode", { id: operationId })}
                </p>
              ) : null}
            </div>
          ) : orderId && isSucceeded && !operation?.readyForPayment ? (
            <div
              className="flex flex-col items-center justify-center text-center py-6"
              role="status"
            >
              <LoaderCircle
                aria-hidden="true"
                className="size-8 animate-spin text-primary"
              />
              <h1 className="mt-4 text-lg font-semibold text-foreground">
                {t("receivedTitle")}
              </h1>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                {t("receivedDescription")}
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Button asChild>
                  <Link href={`/orders/${encodeURIComponent(orderId)}`}>
                    {operation.orderCode
                      ? t("viewOrderDetailWithCode", {
                          code: operation.orderCode,
                        })
                      : t("viewOrderDetail")}
                  </Link>
                </Button>
                <Button
                  onClick={() => void query.refetch()}
                  variant="secondary"
                >
                  {t("refreshStatus")}
                </Button>
              </div>
            </div>
          ) : (
            <div
              className="flex min-h-56 flex-col items-center justify-center text-center"
              role="status"
            >
              <LoaderCircle
                aria-hidden="true"
                className="size-8 animate-spin text-primary"
              />
              <h1 className="mt-4 text-lg font-semibold">
                {t("preparingTitle")}
              </h1>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                {t("preparingDescription")}
              </p>
              {operationId ? (
                <span className="mt-4 text-xs text-muted-foreground font-mono">
                  {t("checkCode", { id: operationId })}
                </span>
              ) : null}
            </div>
          )}
        </div>
      </Container>
    </div>
  );
}
