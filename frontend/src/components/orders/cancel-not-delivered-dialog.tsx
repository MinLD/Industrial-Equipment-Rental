"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertTriangle, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cancelNotDelivered } from "@/services/rental-returns-service";

type CancelNotDeliveredDialogProps = {
  itemId: string;
  itemName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
};

export function CancelNotDeliveredDialog({
  itemId,
  itemName,
  open,
  onOpenChange,
  onSuccess,
}: CancelNotDeliveredDialogProps) {
  const t = useTranslations("orders");
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    setIsSubmitting(true);
    try {
      const result = await cancelNotDelivered(itemId, {
        reason: reason.trim() || null,
      });

      if (!result.success) {
        toast.error(result.error.message || t("cancelNotDeliveredDialog.errorDefault"));
        return;
      }

      toast.success(t("cancelNotDeliveredDialog.success"));
      onOpenChange(false);
      router.refresh();
      onSuccess?.();
    } catch {
      toast.error(t("cancelNotDeliveredDialog.errorException"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2 text-rose-600">
            <AlertTriangle className="size-5 shrink-0" />
            <DialogTitle>{t("cancelNotDeliveredDialog.title")}</DialogTitle>
          </div>
          <DialogDescription>
            {t("cancelNotDeliveredDialog.descriptionPrefix")}<strong>{itemName}</strong>.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4 py-2" onSubmit={handleSubmit}>
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
            <p className="font-semibold">{t("cancelNotDeliveredDialog.refundPolicyTitle")}</p>
            <p>
              {t("cancelNotDeliveredDialog.refundPolicyBodyBefore")}<strong>{t("cancelNotDeliveredDialog.refundPolicyRental")}</strong>{t("cancelNotDeliveredDialog.refundPolicyAnd")}<strong>{t("cancelNotDeliveredDialog.refundPolicyDeposit")}</strong>{t("cancelNotDeliveredDialog.refundPolicyAfter")}
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground" htmlFor="cancel-reason">
              {t("cancelNotDeliveredDialog.reasonLabel")}
            </label>
            <Input
              id="cancel-reason"
              maxLength={500}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t("cancelNotDeliveredDialog.reasonPlaceholder")}
              value={reason}
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
              type="button"
              variant="secondary"
            >
              {t("cancelNotDeliveredDialog.back")}
            </Button>
            <Button
              className="bg-rose-600 text-white hover:bg-rose-700"
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                  {t("cancelNotDeliveredDialog.submitting")}
                </>
              ) : (
                <>
                  <XCircle className="mr-1.5 size-4" />
                  {t("cancelNotDeliveredDialog.submit")}
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
