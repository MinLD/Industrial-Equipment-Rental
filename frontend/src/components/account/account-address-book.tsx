"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { AddressCreateDialog } from "@/components/account/address-create-dialog";
import { AddressDeleteDialog } from "@/components/account/address-delete-dialog";
import { AddressEditDialog } from "@/components/account/address-edit-dialog";
import { ErrorState } from "@/components/error-state";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/services/api-error";
import { getRenterAddresses, setDefaultRenterAddress } from "@/services/renter-address-service";
import type { RenterAddress } from "@/types/renter-address";

const MAX_ADDRESSES = 10;

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function AccountAddressBook({
  initialAddresses,
  initialError,
  userId,
}: {
  initialAddresses: RenterAddress[] | null;
  initialError: string | null;
  userId: string;
}) {
  const t = useTranslations("account");
  const queryClient = useQueryClient();
  const queryKey = ["renter-addresses", userId] as const;
  const addressesQuery = useQuery({
    queryKey,
    queryFn: getRenterAddresses,
    initialData: initialAddresses ?? undefined,
    staleTime: Infinity,
    retry: 1,
  });
  const addresses = addressesQuery.data;
  const is404 =
    addressesQuery.error instanceof ApiError && addressesQuery.error.status === 404;
  const loadError = is404
    ? null
    : addressesQuery.error
      ? errorMessage(addressesQuery.error, t("addresses.loadErrorFallback"))
      : addresses === undefined
        ? initialError
        : null;
  const invalidateAddresses = () => queryClient.invalidateQueries({ queryKey });
  const defaultMutation = useMutation({
    mutationFn: setDefaultRenterAddress,
    onSuccess: invalidateAddresses,
  });
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<RenterAddress | null>(null);
  const [deleting, setDeleting] = useState<RenterAddress | null>(null);

  async function makeDefault(address: RenterAddress) {
    if (defaultMutation.isPending || address.isDefault) return;
    try {
      await defaultMutation.mutateAsync(address.id);
      toast.success(t("addresses.setDefaultSuccess"));
    } catch (error) {
      toast.error(errorMessage(error, t("addresses.setDefaultError")));
    }
  }

  const orderedAddresses = [...(addresses ?? [])].sort(
    (a, b) => Number(b.isDefault) - Number(a.isDefault),
  );

  return (
    <section className="flex min-h-[400px] flex-col rounded-lg border border-border bg-background p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5">
        <div>
          <h1 className="text-xl font-bold text-foreground">
            {t("addresses.title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("addresses.description")}
          </p>
        </div>
        <Button
          disabled={defaultMutation.isPending || Boolean(addresses && addresses.length >= MAX_ADDRESSES)}
          onClick={() => setCreating(true)}
          type="button"
        >
          <Plus size={16} /> {t("addresses.addButton")}
        </Button>
      </div>

      {loadError ? (
        <ErrorState
          action={
            <Button
              disabled={addressesQuery.isFetching}
              onClick={() => void addressesQuery.refetch()}
              type="button"
            >
              {addressesQuery.isFetching
                ? t("common.retrying")
                : t("common.retry")}
            </Button>
          }
          className="flex-1 pb-4"
          description={t("addresses.loadErrorDescription")}
          title={t("addresses.loadErrorTitle")}
        />
      ) : addresses?.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <MapPin aria-hidden="true" className="text-primary" size={27} />
          <h2 className="mt-4 font-semibold">{t("addresses.emptyTitle")}</h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            {t("addresses.emptyDescription")}
          </p>
        </div>
      ) : addresses ? (
        <div className="max-h-[280px] overflow-y-auto overscroll-contain">
          {orderedAddresses.map((address) => (
            <article className="flex flex-col gap-4 py-5 sm:flex-row sm:justify-between" key={address.id}>
              <div className="flex min-w-0 gap-3">
                <MapPin aria-hidden="true" className="mt-0.5 shrink-0 text-primary" size={17} />
                <div className="min-w-0 space-y-1.5 text-sm">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <strong className="font-semibold text-foreground">{address.recipientName}</strong>
                    <span className="text-muted-foreground">{address.recipientPhone}</span>
                    {address.isDefault && (
                      <span className="text-xs font-semibold text-primary">
                        {t("common.default")}
                      </span>
                    )}
                  </div>
                  <p className="break-words text-foreground">{address.addressDetail}, {address.province}</p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-start gap-1 sm:justify-end">
                {!address.isDefault && (
                  <Button
                    aria-label={t("addresses.setDefaultAriaLabel", {
                      name: address.recipientName,
                    })}
                    disabled={defaultMutation.isPending}
                    onClick={() => void makeDefault(address)}
                    size="sm"
                    type="button"
                    variant="default"
                  >
                    <Star size={14} /> {t("common.setDefault")}
                  </Button>
                )}
                <Button
                  aria-label={t("addresses.editAriaLabel", {
                    name: address.recipientName,
                  })}
                  disabled={defaultMutation.isPending}
                  onClick={() => setEditing(address)}
                  size="sm"
                  type="button"
                  variant="default"
                >
                  <Pencil size={14} /> {t("common.edit")}
                </Button>
                <Button
                  aria-label={t("addresses.deleteAriaLabel", {
                    name: address.recipientName,
                  })}
                  className="text-error hover:text-error"
                  disabled={defaultMutation.isPending}
                  onClick={() => setDeleting(address)}
                  size="sm"
                  type="button"
                  variant="default"
                >
                  <Trash2 size={14} /> {t("common.delete")}
                </Button>
              </div>
            </article>
          ))}
        </div>
      ) : null}

      {creating && (
        <AddressCreateDialog
          isFirstAddress={addresses?.length === 0}
          onChanged={invalidateAddresses}
          onClose={() => setCreating(false)}
        />
      )}
      {editing && (
        <AddressEditDialog
          address={editing}
          onChanged={invalidateAddresses}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <AddressDeleteDialog
          address={deleting}
          onChanged={invalidateAddresses}
          onClose={() => setDeleting(null)}
        />
      )}
    </section>
  );
}
