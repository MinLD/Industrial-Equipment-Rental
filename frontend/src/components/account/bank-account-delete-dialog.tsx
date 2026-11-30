"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { deleteRenterBankAccountAction } from "@/services/actions/renter-bank-account-actions";
import type { RenterBankAccount } from "@/types/renter-bank-account";

export function BankAccountDeleteDialog({
  account,
  onChanged,
  onClose,
}: {
  account: RenterBankAccount;
  onChanged: () => Promise<unknown>;
  onClose: () => void;
}) {
  const t = useTranslations("account");
  const [isDeleting, setIsDeleting] = useState(false);

  async function removeAccount() {
    if (isDeleting) return;
    setIsDeleting(true);
    try {
      const result = await deleteRenterBankAccountAction(account.id);
      if (!result.success) {
        throw new Error(result.error.message);
      }
      await onChanged();
      onClose();
      toast.success(t("bankAccounts.delete.success"));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("bankAccounts.delete.error"),
      );
    } finally {
      setIsDeleting(false);
    }
  }
  const accountLabel = [account.bankCode, account.accountNumber]
    .filter(Boolean)
    .join(" - ");

  return (
    <ConfirmDialog
      confirmLabel={t("bankAccounts.delete.confirmLabel")}
      description={
        accountLabel
          ? t("bankAccounts.delete.description", { account: accountLabel })
          : t("bankAccounts.delete.descriptionFallback")
      }
      icon={<Trash2 size={18} />}
      isSubmitting={isDeleting}
      onConfirm={() => void removeAccount()}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      open
      title={t("bankAccounts.delete.title")}
      variant="danger"
    />
  );
}
