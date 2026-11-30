"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CheckCircle2, Loader2, PackageCheck } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { acknowledgeReceipt } from "@/services/rental-returns-service";
import type { RenterUnit } from "@/types/rental-returns";
import { UnitHandoverEvidence } from "./unit-handover-evidence";

type AcknowledgeReceiptDialogProps = {
  itemId: string;
  itemName: string;
  units: RenterUnit[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
};

export function AcknowledgeReceiptDialog({
  itemId,
  itemName,
  units,
  open,
  onOpenChange,
  onSuccess,
}: AcknowledgeReceiptDialogProps) {
  const t = useTranslations("orders");
  const router = useRouter();
  const [note, setNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    setIsSubmitting(true);
    try {
      const result = await acknowledgeReceipt(itemId, {
        note: note.trim() || null,
      });

      if (!result.success) {
        toast.error(result.error.message || t("acknowledgeDialog.errorDefault"));
        return;
      }

      toast.success(t("acknowledgeDialog.success"));
      onOpenChange(false);
      router.refresh();
      onSuccess?.();
    } catch {
      toast.error(t("acknowledgeDialog.errorException"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <div className="flex items-center gap-2 text-emerald-600">
            <PackageCheck className="size-5 shrink-0" />
            <DialogTitle>{t("acknowledgeDialog.title")}</DialogTitle>
          </div>
          <DialogDescription>
            {t("acknowledgeDialog.descriptionPrefix")}<strong>{itemName}</strong>.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4 py-2" onSubmit={handleSubmit}>
          <p className="text-xs text-muted-foreground">{t("acknowledgeDialog.compareHint")}</p>
          <UnitHandoverEvidence itemId={itemId} units={units} />
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground" htmlFor="ack-note">
              {t("acknowledgeDialog.noteLabel")}
            </label>
            <Textarea
              id="ack-note"
              maxLength={2000}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("acknowledgeDialog.notePlaceholder")}
              rows={3}
              value={note}
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
              type="button"
              variant="secondary"
            >
              {t("acknowledgeDialog.cancel")}
            </Button>
            <Button
              className="bg-emerald-600 text-white hover:bg-emerald-700"
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                  {t("acknowledgeDialog.submitting")}
                </>
              ) : (
                <>
                  <CheckCircle2 className="mr-1.5 size-4" />
                  {t("acknowledgeDialog.submit")}
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
