"use client";

import { useMutation } from "@tanstack/react-query";
import { Ban } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { QueryProvider } from "@/providers/query-provider";
import { ApiError } from "@/services/api-error";
import { cancelRenterOrder } from "@/services/renter-order-service";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

type CancelAttempt = { idempotencyKey: string; reason: string };

export function OrderCancelAction({ orderId }: { orderId: string }) {
  return (
    <QueryProvider>
      <OrderCancelActionContent orderId={orderId} />
    </QueryProvider>
  );
}

function OrderCancelActionContent({ orderId }: { orderId: string }) {
  const t = useTranslations("orders");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [attempt, setAttempt] = useState<CancelAttempt | null>(null);
  const mutation = useMutation({
    mutationFn: (attempt: CancelAttempt) => cancelRenterOrder(orderId, attempt.reason, attempt.idempotencyKey),
  });

  async function confirmCancel() {
    if (mutation.isPending) return;
    const currentAttempt = {
      idempotencyKey: crypto.randomUUID(),
      reason: reason.trim(),
    };
    setAttempt(currentAttempt);
    try {
      const result = await mutation.mutateAsync(currentAttempt);
      setAttempt(null);
      setOpen(false);
      toast.success(
        result.orderCode
          ? t("cancelOrder.successWithCode", { code: result.orderCode })
          : t("cancelOrder.success"),
      );
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setAttempt(null);
        setOpen(false);
        toast.error(error.message || t("cancelOrder.errorConflict"));
        router.refresh();
      } else if (error instanceof ApiError && error.status === 400) {
        setAttempt(null);
        toast.error(error.message || t("cancelOrder.errorBadReason"));
      } else {
        toast.error(error instanceof Error ? error.message : t("cancelOrder.errorGeneric"));
      }
    }
  }

  function handleOpenChange(nextOpen: boolean) {
    if (mutation.isPending) return;
    setOpen(nextOpen);
    if (!nextOpen && !attempt) {
      setReason("");
      mutation.reset();
    }
  }

  return (
    <>
      <Button
        className="text-red-600 hover:bg-red-50 hover:text-red-700"
        onClick={() => setOpen(true)}
        size="sm"
        type="button"
        variant="secondary"
      >
        <Ban aria-hidden="true" className="size-3.5" />
        {t("cancelOrder.button")}
      </Button>
      <Dialog onOpenChange={handleOpenChange} open={open}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("cancelOrder.dialogTitle")}</DialogTitle>
            <DialogDescription>
              {t("cancelOrder.dialogDescription")}
            </DialogDescription>
          </DialogHeader>
          <div>
            <label className="mb-2 block text-sm font-medium" htmlFor={`cancel-reason-${orderId}`}>
              {t("cancelOrder.reasonLabel")} <span className="font-normal text-muted-foreground">{t("cancelOrder.optional")}</span>
            </label>
            <Textarea
              disabled={Boolean(attempt) || mutation.isPending}
              id={`cancel-reason-${orderId}`}
              onChange={(event) => setReason(event.target.value)}
              placeholder={t("cancelOrder.reasonPlaceholder")}
              value={attempt?.reason ?? reason}
            />
            {mutation.isError && mutation.error instanceof ApiError && mutation.error.status === 503 && (
              <p className="mt-2 text-sm text-muted-foreground" role="status">
                {t("cancelOrder.retryHint")}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button disabled={mutation.isPending} onClick={() => handleOpenChange(false)} type="button" variant="secondary">
              {t("cancelOrder.close")}
            </Button>
            <Button
              className="bg-red-600 text-white hover:bg-red-700 focus-visible:outline-red-600"
              disabled={mutation.isPending}
              onClick={() => void confirmCancel()}
              type="button"
            >
              {mutation.isPending ? t("cancelOrder.cancelling") : attempt ? t("cancelOrder.retry") : t("cancelOrder.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
