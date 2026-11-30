"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import type { ApiErrorDetails } from "@/services/api-error";
import type {
  SupplierDecisionAction,
  SupplierOrderDetail,
  SupplierOrderSummary,
  SupplierOrdersActions,
  SupplierRejectRequest,
} from "@/types/supplier-orders";
import {
  clearSupplierDecisionAttempt,
  getSupplierDecisionAttempt,
  isOrderPendingSupplierConfirmation,
  type SupplierDecisionAttempt,
} from "@/utils/supplier-orders";

export function useOwnOrdersController({
  userId, fetchOrder, acceptOrder, rejectOrder, onChanged,
}: Pick<SupplierOrdersActions, "fetchOrder" | "acceptOrder" | "rejectOrder"> & {
  userId: string;
  onChanged: () => void;
}) {
  const t = useTranslations("own");
  const getDecisionState = useCallback((targetOrder: SupplierOrderDetail, timestamp: number) => {
    const items = targetOrder.items ?? [];
    const deadlines = items.flatMap((item) => {
      if (!item.supplierConfirmationDeadline) return [];
      const ts = Date.parse(item.supplierConfirmationDeadline);
      return Number.isFinite(ts) ? [ts] : [];
    });
    const deadline = deadlines.length ? Math.min(...deadlines) : null;
    let reason: string | null = null;
    if (!isOrderPendingSupplierConfirmation(targetOrder.status)) {
      reason = targetOrder.status === "PENDING_PAYMENT"
        ? t("orders.controller.decisionReasons.pendingPayment")
        : t("orders.controller.decisionReasons.statusChanged");
    } else if (!targetOrder.paidAt) {
      reason = t("orders.controller.decisionReasons.unpaid");
    } else if (!items.length || items.some((item) => !isOrderPendingSupplierConfirmation(item.status))) {
      reason = t("orders.controller.decisionReasons.itemsChanged");
    } else if (deadline !== null && timestamp >= deadline) {
      reason = t("orders.controller.decisionReasons.expired");
    }
    return { canDecide: reason === null, reason, deadline };
  }, [t]);
  const [selectedOrder, setSelectedOrder] = useState<SupplierOrderSummary | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [order, setOrder] = useState<SupplierOrderDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [action, setAction] = useState<SupplierDecisionAction | null>(null);
  const [decisionError, setDecisionError] = useState<ApiErrorDetails | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [now, setNow] = useState(0);
  const selectedId = useRef<string | null>(null);
  const requestId = useRef(0);
  const submitting = useRef(false);
  const attempt = useRef<SupplierDecisionAttempt | null>(null);

  const loadOrder = useCallback(async (id: string, quiet = false): Promise<SupplierOrderDetail | null> => {
    const currentRequest = ++requestId.current;
    if (quiet) {
      setIsRefreshing(true);
      setRefreshError(null);
    } else {
      setIsLoading(true);
      setDetailError(null);
      setRefreshError(null);
    }
    try {
      const result = await fetchOrder(id);
      if (currentRequest !== requestId.current || selectedId.current !== id) return null;
      if (result.success) {
        setNow(Date.now());
        setOrder(result.data);
        if (quiet) {
          setRefreshError(null);
        } else {
          setDetailError(null);
        }
        return result.data;
      } else {
        if (quiet) {
          setRefreshError(result.error.message);
        } else {
          setDetailError(result.error.message);
        }
        return null;
      }
    } catch (error) {
      if (currentRequest === requestId.current && selectedId.current === id) {
        const message = error instanceof Error ? error.message : t("orders.controller.loadDetailError");
        if (quiet) {
          setRefreshError(message);
        } else {
          setDetailError(message);
        }
      }
      return null;
    } finally {
      if (currentRequest === requestId.current) {
        if (quiet) {
          setIsRefreshing(false);
        } else {
          setIsLoading(false);
        }
      }
    }
  }, [fetchOrder, t]);

  useEffect(() => () => { ++requestId.current; }, []);

  const pending = isOrderPendingSupplierConfirmation(order?.status);
  useEffect(() => {
    if (!selectedOrder || !pending) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [selectedOrder, pending]);

  useEffect(() => {
    if (!selectedOrder || !pending || action || isSubmitting) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadOrder(selectedOrder.subOrderId, true);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [selectedOrder, pending, action, isSubmitting, loadOrder]);

  function openOrder(summary: SupplierOrderSummary) {
    if (submitting.current) return;
    selectedId.current = summary.subOrderId;
    setIsDrawerOpen(true);
    setSelectedOrder(summary);
    setOrder(null);
    setAction(null);
    setDecisionError(null);
    setRefreshError(null);
    void loadOrder(summary.subOrderId, false);
  }

  function closeOrder() {
    if (submitting.current) return;
    selectedId.current = null;
    ++requestId.current;
    setIsDrawerOpen(false);
    setSelectedOrder(null);
    setOrder(null);
    setDetailError(null);
    setRefreshError(null);
    setIsLoading(false);
    setIsRefreshing(false);
    setAction(null);
    setDecisionError(null);
  }

  async function openQuickDecision(
    summary: SupplierOrderSummary,
    nextAction: SupplierDecisionAction,
  ) {
    if (submitting.current) return;
    selectedId.current = summary.subOrderId;
    setIsDrawerOpen(false);
    setSelectedOrder(summary);
    setOrder(null);
    setAction(null);
    setDecisionError(null);
    setIsLoading(true);
    try {
      const result = await fetchOrder(summary.subOrderId);
      if (selectedId.current !== summary.subOrderId) return;
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }
      setNow(Date.now());
      setOrder(result.data);
      const state = getDecisionState(result.data, Date.now());
      if (!state.canDecide) {
        toast.error(state.reason);
        return;
      }
      setAction(nextAction);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("orders.controller.loadDetailError"),
      );
    } finally {
      setIsLoading(false);
    }
  }

  function openDecision(nextAction: SupplierDecisionAction) {
    if (submitting.current || isLoading || detailError || !order) return;
    const state = getDecisionState(order, Date.now());
    if (!state.canDecide) {
      toast.error(state.reason);
      return;
    }
    setAction(nextAction);
    setDecisionError(null);
  }

  function closeDecision() {
    if (submitting.current) return;
    setAction(null);
    setDecisionError(null);
    if (!isDrawerOpen) {
      selectedId.current = null;
      setSelectedOrder(null);
      setOrder(null);
    }
  }

  async function submitDecision(request?: SupplierRejectRequest) {
    if (!order || !action || submitting.current || isLoading || detailError) return;
    const state = getDecisionState(order, Date.now());
    if (!state.canDecide) {
      toast.error(state.reason);
      return;
    }
    if (action === "reject" && !request) return;
    submitting.current = true;
    setIsSubmitting(true);
    setDecisionError(null);
    const id = order.subOrderId;
    try {
      attempt.current = getSupplierDecisionAttempt(userId, id, action, request, attempt.current);
      const result = action === "accept"
        ? await acceptOrder(id, attempt.current.key)
        : await rejectOrder(id, request!, attempt.current.key);
      if (!result.success) {
        setDecisionError(result.error);
        toast.error(result.error.message);
        if ([404, 409, 410].includes(result.error.status)) {
          setAction(null);
          onChanged();
          await loadOrder(id);
        }
        return;
      }
      // The POST body can contain the previous status. Read the current state
      // through GET, and invalidate any older read before refreshing.
      ++requestId.current;
      clearSupplierDecisionAttempt(attempt.current);
      attempt.current = null;
      setAction(null);
      onChanged();
      toast.success(
        action === "accept"
          ? t("orders.controller.acceptSuccess")
          : t("orders.controller.rejectSuccess"),
      );
      if (isDrawerOpen) {
        await loadOrder(id);
      } else {
        selectedId.current = null;
        setSelectedOrder(null);
        setOrder(null);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : t("orders.controller.uncertainError");
      setDecisionError({ status: 0, message, fieldErrors: {} });
      toast.error(message);
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  }


  const decisionState = order ? getDecisionState(order, now) : null;
  return {
    selectedOrder, order, detailError, isLoading, isRefreshing, refreshError, action, decisionError,
    isSubmitting, decisionState, isDrawerOpen,
    canDecide: Boolean(decisionState?.canDecide && !isLoading && !detailError && !isSubmitting),
    openOrder, closeOrder, openDecision, closeDecision, submitDecision,
    openQuickDecision,
    refreshOrder: async (): Promise<void> => {
      if (selectedId.current && !submitting.current) {
        await loadOrder(selectedId.current, true);
      }
    },
  };
}
