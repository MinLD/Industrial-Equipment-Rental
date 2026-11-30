"use client";

import { useMutation } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { deleteRenterAddress } from "@/services/renter-address-service";
import type { RenterAddress } from "@/types/renter-address";

export function AddressDeleteDialog({
  address,
  onChanged,
  onClose,
}: {
  address: RenterAddress;
  onChanged: () => Promise<unknown>;
  onClose: () => void;
}) {
  const t = useTranslations("account");
  const mutation = useMutation({ mutationFn: () => deleteRenterAddress(address.id) });

  async function removeAddress() {
    if (mutation.isPending) return;
    try {
      await mutation.mutateAsync();
      await onChanged();
      onClose();
      toast.success(t("addresses.delete.success"));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("addresses.delete.error"),
      );
    }
  }

  return (
    <ConfirmDialog
      confirmLabel={t("addresses.delete.confirmLabel")}
      description={t("addresses.delete.description")}
      icon={<Trash2 size={18} />}
      isSubmitting={mutation.isPending}
      onConfirm={() => void removeAddress()}
      onOpenChange={(open) => { if (!open) onClose(); }}
      open
      title={t("addresses.delete.title")}
      variant="danger"
    />
  );
}
