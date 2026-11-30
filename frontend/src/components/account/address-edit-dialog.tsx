"use client";

import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import {
  AddressFormFields,
  getAddressFieldErrors,
  type AddressField,
  type AddressFieldErrors,
} from "@/components/account/address-form-fields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { renterAddressSchema } from "@/lib/validations/renter-address";
import { updateRenterAddress } from "@/services/renter-address-service";
import type { RenterAddress, SaveRenterAddressRequest } from "@/types/renter-address";

export function AddressEditDialog({
  address,
  onChanged,
  onClose,
}: {
  address: RenterAddress;
  onChanged: () => Promise<unknown>;
  onClose: () => void;
}) {
  const t = useTranslations("account");
  const [draft, setDraft] = useState<SaveRenterAddressRequest>({
    province: address.province ?? "",
    provinceCode: address.provinceCode ?? "",
    wardCode: address.wardCode ?? "",
    addressDetail: address.addressDetail ?? "",
    recipientName: address.recipientName ?? "",
    recipientPhone: address.recipientPhone ?? "",
  });
  const [fieldErrors, setFieldErrors] = useState<AddressFieldErrors>({});
  const mutation = useMutation({
    mutationFn: (nextAddress: SaveRenterAddressRequest) => updateRenterAddress(address.id, nextAddress),
  });

  function updateDraft(field: AddressField, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutation.isPending) return;

    const parsed = renterAddressSchema.safeParse(draft);
    if (!parsed.success) {
      setFieldErrors(getAddressFieldErrors(parsed.error.flatten().fieldErrors));
      return;
    }

    try {
      await mutation.mutateAsync(parsed.data);
      await onChanged();
      onClose();
      toast.success(t("addresses.edit.success"));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("addresses.edit.error"),
      );
    }
  }

  return (
    <Dialog onOpenChange={(open) => { if (!open && !mutation.isPending) onClose(); }} open>
      <DialogContent className="max-h-[calc(100vh-2rem)] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("addresses.edit.title")}</DialogTitle>
          <DialogDescription>
            {t("addresses.edit.description")}
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(event) => void submit(event)}>
          <AddressFormFields disabled={mutation.isPending} draft={draft} errors={fieldErrors} idPrefix="edit-address" onChange={updateDraft} />
          <DialogFooter className="pt-2">
            <Button disabled={mutation.isPending} onClick={onClose} type="button" variant="secondary">
              {t("common.cancel")}
            </Button>
            <Button disabled={mutation.isPending} type="submit">
              {mutation.isPending ? t("common.saving") : t("common.saveChanges")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
