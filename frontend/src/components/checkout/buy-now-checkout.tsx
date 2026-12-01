"use client";

import {
  AlertCircle,
  ArrowLeft,
  Clock,
  Landmark,
  LoaderCircle,
  MapPin,
  Minus,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Controller } from "react-hook-form";
import { AddressCreateDialog } from "@/components/account/address-create-dialog";
import { AddressDeleteDialog } from "@/components/account/address-delete-dialog";
import { AddressEditDialog } from "@/components/account/address-edit-dialog";
import { BankAccountCreateDialog } from "@/components/account/bank-account-create-dialog";
import { BankAccountDeleteDialog } from "@/components/account/bank-account-delete-dialog";
import { BankAccountEditDialog } from "@/components/account/bank-account-edit-dialog";
import { ErrorState } from "@/components/error-state";
import { Container } from "@/components/layout/container";
import { ProductImage } from "@/components/products/product-image";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { TextareaField } from "@/components/forms/textarea-field";
import { formatDate } from "@/i18n/format";
import { getIntlLocale } from "@/i18n/locales";
import { ApiError } from "@/services/api-error";
import { getRentalDayCount } from "@/utils/product-detail";
import { cn } from "@/utils/cn";
import {
  useBuyNowCheckoutController,
  type BuyNowCheckoutProps,
} from "@/hooks/use-buy-now-checkout-controller";

const MAX_ADDRESSES = 10;
const MAX_BANK_ACCOUNTS = 10;

function formatRate(
  amount: number | null | undefined,
  currency: string | null | undefined,
  intlLocale: "vi-VN" | "en-US",
) {
  if (amount == null || !Number.isFinite(amount)) return "—";
  if (currency) {
    try {
      return new Intl.NumberFormat(intlLocale, {
        style: "currency",
        currency,
        currencyDisplay: "code",
      }).format(amount);
    } catch {
      // Fallback for non-ISO API currency codes
    }
  }
  return `${new Intl.NumberFormat(intlLocale).format(amount)}${currency ? ` ${currency}` : ""}`;
}

function formatIsoRentalDate(
  value: string,
  locale: string,
  fallback: string,
) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return fallback;
  const formatted = formatDate(`${value}T00:00:00Z`, locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  });
  return formatted || fallback;
}

export function BuyNowCheckout(props: BuyNowCheckoutProps) {
  const t = useTranslations("checkout.form");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const {
    product,
    selection,
    quantityInput,
    maxQuantity,
    quantityError,
    quantityEditingDisabled,
    changeQuantity,
    cartItems,
    addressesQuery,
    addresses,
    bankAccountsQuery,
    bankAccounts,
    creatingAddress,
    setCreatingAddress,
    editingAddress,
    setEditingAddress,
    deletingAddress,
    setDeletingAddress,
    creatingBankAccount,
    setCreatingBankAccount,
    deletingBankAccount,
    setDeletingBankAccount,
    editingBankAccount,
    setEditingBankAccount,
    pendingOrder,
    operationId,
    otherAttempt,
    setOtherAttempt,
    legacyAttempt,
    setLegacyAttempt,
    legacyReconcileError,
    isReconcilingLegacy,
    indeterminateError,
    setIndeterminateError,
    pickupAvailable,
    preview,
    isPreviewLoading,
    previewError,
    priceChangeWarning,
    setPriceChangeWarning,
    mutation,
    operationQuery,
    handleReconcileLegacyAttempt,
    control,
    errors,
    register,
    setValue,
    deliveryMethod,
    returnMethod,
    selectedAddressId,
    orderedAddresses,
    orderedBankAccounts,
    isCartMode,
    name,
    price,
    addressLoadError,
    bankAccountsLoadError,
    operation,
    operationFailed,
    displayRentalAmount,
    displayDepositAmount,
    displayDeliveryFee,
    displayReturnFee,
    displayTotalAmount,
    addressActionsDisabled,
    invalidateAddresses,
    invalidateBankAccounts,
    resetFailedOperation,
    handleAddressCreated,
    handleBankAccountCreated,
    onSubmit,
    isSubmitAccepted,
    saveContactToAccount,
    trimmedWatchedPhone,
    trimmedUserPhone,
  } = useBuyNowCheckoutController(props);

  return (
    <div className="flex-1 bg-[#f5f7fa] py-6 sm:py-8">
      <Container>
        <nav
          aria-label={t("breadcrumbAria")}
          className="mb-5 flex items-center gap-2 text-xs text-muted-foreground"
        >
          <Link
            className="hover:text-primary"
            href={product ? `/products/${product.id}` : "/cart"}
          >
            {product ? t("productDetail") : t("cart")}
          </Link>
          <span>/</span>
          <span className="font-medium text-foreground">
            {isCartMode ? t("confirmCartRental") : t("confirmBuyNow")}
          </span>
        </nav>
        <div className="mb-6">
          <h1 className="text-2xl font-bold">{t("heading")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("subheading")}
          </p>
        </div>

        {pendingOrder && (
          <div
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-background p-4"
            role="alert"
          >
            <div>
              <p className="font-semibold">{t("pendingOrderTitle")}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("pendingOrderDescription", {
                  code: pendingOrder.orderCode ?? pendingOrder.orderId,
                })}
              </p>
            </div>
            <Button asChild size="sm">
              <Link
                href={`/orders/${encodeURIComponent(pendingOrder.orderId)}`}
              >
                {t("continuePayment")}
              </Link>
            </Button>
          </div>
        )}

        {priceChangeWarning && (
          <div
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning/30 bg-warning/10 p-4 text-foreground"
            role="alert"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 size-5 shrink-0 text-warning" />
              <div>
                <p className="font-semibold">{t("priceChangedTitle")}</p>
                <p className="mt-0.5 text-xs text-foreground">
                  {priceChangeWarning}
                </p>
              </div>
            </div>
            <Button
              onClick={() => setPriceChangeWarning(null)}
              size="sm"
              type="button"
              variant="secondary"
            >
              {t("acknowledgePriceChange")}
            </Button>
          </div>
        )}

        {indeterminateError && (
          <div
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning/50 bg-warning/10 p-4 text-foreground"
            role="alert"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 size-5 shrink-0 text-warning" />
              <div>
                <p className="font-semibold">{t("indeterminateTitle")}</p>
                <p className="mt-0.5 text-xs text-foreground">
                  {indeterminateError}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button asChild size="sm">
                <Link href="/orders">{t("checkMyOrders")}</Link>
              </Button>
              <Button
                onClick={() => setIndeterminateError(null)}
                size="sm"
                type="button"
                variant="ghost"
              >
                {t("close")}
              </Button>
            </div>
          </div>
        )}

        {otherAttempt && otherAttempt.reference?.id && (
          <div
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-primary/30 bg-primary/5 p-4 text-foreground"
            role="status"
          >
            <div>
              <p className="font-semibold text-sm">{t("otherAttemptTitle")}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {t("otherAttemptDescription", {
                  id: otherAttempt.reference.id,
                })}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button asChild size="sm">
                <Link
                  href={`/checkout/payment?operationId=${encodeURIComponent(
                    otherAttempt.reference.id,
                  )}`}
                >
                  {t("reopenPendingAttempt")}
                </Link>
              </Button>
              <Button
                onClick={() => setOtherAttempt(null)}
                size="sm"
                type="button"
                variant="ghost"
              >
                {t("close")}
              </Button>
            </div>
          </div>
        )}

        {legacyAttempt && legacyAttempt.operationId && (
          <div
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning/30 bg-warning/10 p-4 text-foreground"
            role="status"
          >
            <div>
              <p className="font-semibold text-sm">{t("legacyAttemptTitle")}</p>
              <p className="mt-0.5 text-xs text-foreground">
                {t("legacyAttemptDescription", {
                  id: legacyAttempt.operationId,
                })}
              </p>
              {legacyReconcileError && (
                <p className="mt-1 text-xs text-error font-medium">
                  {legacyReconcileError}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                disabled={isReconcilingLegacy}
                onClick={() => void handleReconcileLegacyAttempt()}
                size="sm"
                type="button"
              >
                {isReconcilingLegacy ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : null}
                {t("reconcileLegacy")}
              </Button>
              <Button
                onClick={() => setLegacyAttempt(null)}
                size="sm"
                type="button"
                variant="ghost"
              >
                {t("close")}
              </Button>
            </div>
          </div>
        )}

        {operationId && (
          <div
            className="mb-5 rounded-lg border border-border bg-background p-5 shadow-sm"
            role={
              operationFailed || operationQuery.isError ? "alert" : "status"
            }
          >
            {operationFailed ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-error">
                    {t("operationFailedTitle")}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {operation?.errorMessage || t("operationFailedFallback")}
                  </p>
                  {operationId && (
                    <p className="mt-1 text-xs text-muted-foreground font-mono">
                      {t("operationCode", { id: operationId })}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button onClick={resetFailedOperation} type="button">
                    {t("retrySubmit")}
                  </Button>
                  <Button asChild variant="secondary">
                    <Link href="/orders">{t("viewMyOrders")}</Link>
                  </Button>
                </div>
              </div>
            ) : operationQuery.error instanceof ApiError &&
              (operationQuery.error.status === 403 ||
                operationQuery.error.status === 404) ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-foreground">
                    {t("operationVerifyErrorTitle")}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t("operationVerifyErrorDescription")}
                  </p>
                  {operationId && (
                    <p className="mt-1 text-xs text-muted-foreground font-mono">
                      {t("referenceCode", { id: operationId })}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    disabled={operationQuery.isFetching}
                    onClick={() => void operationQuery.refetch()}
                    type="button"
                  >
                    {t("retry")}
                  </Button>
                  <Button asChild variant="secondary">
                    <Link href="/orders">{t("viewMyOrders")}</Link>
                  </Button>
                </div>
              </div>
            ) : operationQuery.isError && !operation ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold">
                    {t("operationCheckErrorTitle")}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t("operationCheckErrorDescription")}
                  </p>
                  {operationId && (
                    <p className="mt-1 text-xs text-muted-foreground font-mono">
                      {t("referenceCode", { id: operationId })}
                    </p>
                  )}
                </div>
                <Button
                  disabled={operationQuery.isFetching}
                  onClick={() => void operationQuery.refetch()}
                  type="button"
                  variant="secondary"
                >
                  {t("checkAgain")}
                </Button>
              </div>
            ) : operation?.orderId && !operation?.readyForPayment ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <LoaderCircle className="size-5 animate-spin text-primary" />
                  <div>
                    <p className="font-medium text-sm">
                      {t("operationPreparingInvoice")}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {t("orderCode", {
                        code: operation.orderCode || operation.orderId,
                      })}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button asChild size="sm">
                    <Link
                      href={`/orders/${encodeURIComponent(operation.orderId)}`}
                    >
                      {t("viewOrderDetail")}
                    </Link>
                  </Button>
                  <Button
                    disabled={operationQuery.isFetching}
                    onClick={() => void operationQuery.refetch()}
                    size="sm"
                    type="button"
                    variant="secondary"
                  >
                    {t("refresh")}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <LoaderCircle className="size-5 animate-spin text-primary" />
                <p className="font-medium text-sm">
                  {t("operationProcessing")}
                </p>
              </div>
            )}
          </div>
        )}

        <form
          className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]"
          onSubmit={onSubmit}
        >
          <div className="min-w-0 space-y-5">
            {/* Delivery Method Selection */}
            <section className="rounded-lg border border-border bg-background p-5 shadow-sm sm:p-6">
              <h2 className="text-lg font-semibold">
                {t("deliveryMethodHeading")}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("deliveryMethodSubheading")}
              </p>
              <Controller
                control={control}
                name="deliveryMethod"
                render={({ field }) => (
                  <RadioGroup
                    aria-label={t("deliveryMethodHeading")}
                    className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
                    disabled={addressActionsDisabled}
                    name={field.name}
                    onBlur={field.onBlur}
                    onValueChange={(value) => {
                      field.onChange(value);
                      setValue(
                        "returnMethod",
                        value === "Pickup" ? "Pickup" : "Return",
                      );
                      if (value === "Delivery")
                        setValue("saveContactToAccount", false);
                    }}
                    value={field.value}
                  >
                    <label
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-lg border p-4 text-left transition-colors",
                        field.value === "Delivery"
                          ? "border-primary bg-primary/5 text-foreground ring-1 ring-primary"
                          : "border-border hover:border-border/80",
                      )}
                      htmlFor="checkout-delivery-delivery"
                    >
                      <RadioGroupItem
                        className="mt-1"
                        id="checkout-delivery-delivery"
                        ref={field.ref}
                        value="Delivery"
                      />
                      <MapPin className="mt-0.5 size-5 shrink-0 text-primary" />
                      <div>
                        <p className="text-sm font-semibold">
                          {t("deliveryOptionTitle")}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {t("deliveryOptionDescription")}
                        </p>
                      </div>
                    </label>
                    <label
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-lg border p-4 text-left transition-colors",
                        field.value === "Pickup"
                          ? "border-primary bg-primary/5 text-foreground ring-1 ring-primary"
                          : "border-border hover:border-border/80",
                      )}
                      htmlFor="checkout-delivery-pickup"
                    >
                      <RadioGroupItem
                        className="mt-1"
                        disabled={pickupAvailable === false}
                        id="checkout-delivery-pickup"
                        value="Pickup"
                      />
                      <Package className="mt-0.5 size-5 shrink-0 text-primary" />
                      <div>
                        <p className="text-sm font-semibold">
                          {t("pickupOptionTitle")}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {t("pickupOptionDescription")}
                        </p>
                      </div>
                    </label>
                  </RadioGroup>
                )}
              />
              {errors.deliveryMethod && (
                <p className="mt-2 text-xs text-error" role="alert">
                  {errors.deliveryMethod.message}
                </p>
              )}
            </section>

            {/* Delivery Mode Section */}
            {deliveryMethod === "Delivery" ? (
              <section className="rounded-lg border border-border bg-background p-5 shadow-sm sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold">
                      {t("addressHeading")}
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {t("addressSubheading")}
                    </p>
                  </div>
                  <Button
                    disabled={
                      addressActionsDisabled ||
                      !addresses ||
                      addressesQuery.isError ||
                      addresses.length >= MAX_ADDRESSES
                    }
                    onClick={() => setCreatingAddress(true)}
                    size="sm"
                    type="button"
                    variant="secondary"
                  >
                    <Plus className="size-4" /> {t("addAddress")}
                  </Button>
                </div>

                {addressLoadError ? (
                  <ErrorState
                    action={
                      <Button
                        disabled={addressesQuery.isFetching}
                        onClick={() => void addressesQuery.refetch()}
                        size="sm"
                        type="button"
                      >
                        {t("retry")}
                      </Button>
                    }
                    className="min-h-56"
                    description={t("addressErrorDescription")}
                    title={t("addressErrorTitle")}
                  />
                ) : addresses?.length === 0 ? (
                  <p className="py-10 text-center text-sm text-muted-foreground">
                    {t("noAddresses")}
                  </p>
                ) : addresses ? (
                  <Controller
                    control={control}
                    name="addressId"
                    render={({ field }) => (
                      <RadioGroup
                        aria-label={t("addressHeading")}
                        className="mt-4 max-h-72 overflow-y-auto"
                        disabled={addressActionsDisabled}
                        onValueChange={field.onChange}
                        value={field.value}
                      >
                        {orderedAddresses.map((address) => (
                          <div
                            className="flex flex-col gap-2 rounded border border-border p-3 data-[selected=true]:border-primary sm:flex-row sm:items-start sm:gap-3"
                            data-selected={field.value === address.id}
                            key={address.id}
                          >
                            <label
                              className="flex min-w-0 flex-1 cursor-pointer items-start gap-3"
                              htmlFor={`checkout-address-${address.id}`}
                            >
                              <RadioGroupItem
                                aria-label={t("selectAddressAria", {
                                  name: address.recipientName,
                                })}
                                className="mt-1"
                                id={`checkout-address-${address.id}`}
                                value={address.id}
                              />
                              <MapPin
                                aria-hidden="true"
                                className="mt-0.5 size-4 shrink-0 text-primary"
                              />
                              <span className="min-w-0 text-sm">
                                <span className="flex flex-wrap gap-x-2">
                                  <strong>{address.recipientName}</strong>
                                  <span className="text-muted-foreground">
                                    {address.recipientPhone}
                                  </span>
                                  {address.isDefault && (
                                    <span className="text-xs text-primary font-medium">
                                      {t("defaultBadge")}
                                    </span>
                                  )}
                                </span>
                                <span className="mt-1 block break-words text-muted-foreground">
                                  {address.addressDetail}, {address.province}
                                </span>
                              </span>
                            </label>
                            <div className="flex shrink-0 justify-end gap-1">
                              <Button
                                aria-label={t("editAddressAria", {
                                  name: address.recipientName,
                                })}
                                disabled={addressActionsDisabled}
                                onClick={() => setEditingAddress(address)}
                                size="sm"
                                type="button"
                                variant="secondary"
                              >
                                <Pencil
                                  aria-hidden="true"
                                  className="size-3.5"
                                />{" "}
                                {t("edit")}
                              </Button>
                              <Button
                                aria-label={t("deleteAddressAria", {
                                  name: address.recipientName,
                                })}
                                className="text-error hover:text-error"
                                disabled={addressActionsDisabled}
                                onClick={() => setDeletingAddress(address)}
                                size="sm"
                                type="button"
                                variant="secondary"
                              >
                                <Trash2
                                  aria-hidden="true"
                                  className="size-3.5"
                                />{" "}
                                {t("delete")}
                              </Button>
                            </div>
                          </div>
                        ))}
                      </RadioGroup>
                    )}
                  />
                ) : null}
                {errors.addressId && (
                  <p className="mt-2 text-xs text-error" role="alert">
                    {errors.addressId.message}
                  </p>
                )}

                {/* Return Method Selector for Delivery */}
                <div className="mt-5 border-t border-border pt-4">
                  <label className="mb-2 block text-sm font-semibold text-foreground">
                    {t("returnMethodLabel")}
                  </label>
                  <Controller
                    control={control}
                    name="returnMethod"
                    render={({ field }) => (
                      <RadioGroup
                        aria-label={t("returnMethodLabel")}
                        className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                        disabled={addressActionsDisabled}
                        name={field.name}
                        onBlur={field.onBlur}
                        onValueChange={field.onChange}
                        value={field.value}
                      >
                        <label
                          className={cn(
                            "flex cursor-pointer items-start gap-2.5 rounded-md border p-3 text-left transition-colors text-xs",
                            field.value === "Return"
                              ? "border-primary bg-primary/5 text-foreground ring-1 ring-primary"
                              : "border-border hover:border-border/80",
                          )}
                          htmlFor="checkout-return-return"
                        >
                          <RadioGroupItem
                            className="mt-0.5"
                            id="checkout-return-return"
                            ref={field.ref}
                            value="Return"
                          />
                          <RotateCcw className="mt-0.5 size-4 shrink-0 text-primary" />
                          <div>
                            <p className="font-semibold">
                              {t("returnBySupplierTitle")}
                            </p>
                            <p className="mt-0.5 text-muted-foreground">
                              {t("returnBySupplierDescription")}
                            </p>
                          </div>
                        </label>
                        <label
                          className={cn(
                            "flex cursor-pointer items-start gap-2.5 rounded-md border p-3 text-left transition-colors text-xs",
                            field.value === "Pickup"
                              ? "border-primary bg-primary/5 text-foreground ring-1 ring-primary"
                              : "border-border hover:border-border/80",
                          )}
                          htmlFor="checkout-return-pickup"
                        >
                          <RadioGroupItem
                            className="mt-0.5"
                            disabled={pickupAvailable === false}
                            id="checkout-return-pickup"
                            value="Pickup"
                          />
                          <Package className="mt-0.5 size-4 shrink-0 text-primary" />
                          <div>
                            <p className="font-semibold">
                              {t("returnSelfTitle")}
                            </p>
                            <p className="mt-0.5 text-muted-foreground">
                              {t("returnSelfDescription")}
                            </p>
                          </div>
                        </label>
                      </RadioGroup>
                    )}
                  />
                  {errors.returnMethod && (
                    <p className="mt-1 text-xs text-error" role="alert">
                      {errors.returnMethod.message}
                    </p>
                  )}
                </div>

                <div className="mt-4">
                  <TextareaField
                    error={errors.deliveryNote?.message}
                    id="checkout-delivery-note"
                    label={t("deliveryNoteLabel")}
                    maxLength={500}
                    placeholder={t("deliveryNotePlaceholder")}
                    {...register("deliveryNote")}
                  />
                </div>
              </section>
            ) : (
              /* Pickup Mode Section */
              <section className="rounded-lg border border-border bg-background p-5 shadow-sm sm:p-6">
                <div className="flex items-center gap-2">
                  <Package className="size-5 text-primary" />
                  <h2 className="text-lg font-semibold">
                    {t("pickupHeading")}
                  </h2>
                </div>

                {/* Warehouse Location & Hours */}
                <div className="mt-4 rounded-lg border border-border bg-muted/40 p-4 text-sm space-y-2.5">
                  <div className="flex items-center gap-2 font-semibold text-foreground">
                    <MapPin className="size-4 text-primary" />
                    <span>{t("supplierWarehouseTitle")}</span>
                  </div>
                  {preview?.warehouseAddress?.addressDetail ? (
                    <p className="font-medium text-foreground">
                      {[
                        preview.warehouseAddress.addressDetail,
                        preview.warehouseAddress.wardName,
                        preview.warehouseAddress.provinceName,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  ) : product?.warehouseArea?.provinceName ? (
                    <p className="font-medium text-foreground">
                      {product.warehouseArea.wardName
                        ? `${product.warehouseArea.wardName}, `
                        : ""}
                      {product.warehouseArea.provinceName}
                    </p>
                  ) : (
                    <p className="text-muted-foreground">
                      {t("supplierMainWarehouseFallback")}
                    </p>
                  )}

                  <div className="space-y-1 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                    <p>
                      <strong>{t("pickupHoursLabel")}</strong>{" "}
                      {t("pickupHoursValue")}
                    </p>
                    <p>
                      <strong>{t("pickupGuideLabel")}</strong>{" "}
                      {t("pickupGuideValue")}
                    </p>
                    <p>
                      <strong>{t("pickupReturnLabel")}</strong>{" "}
                      {t("pickupReturnValue")}
                    </p>
                  </div>
                </div>

                {/* Recipient Details */}
                <div className="mt-5 space-y-3">
                  <h3 className="text-sm font-semibold text-foreground">
                    {t("recipientSectionTitle")}
                  </h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <TextField
                      error={errors.recipientName?.message}
                      id="checkout-recipient-name"
                      label={t("recipientNameLabel")}
                      placeholder={t("recipientNamePlaceholder")}
                      {...register("recipientName")}
                    />
                    <div>
                      <TextField
                        error={errors.recipientPhone?.message}
                        id="checkout-recipient-phone"
                        label={t("recipientPhoneLabel")}
                        placeholder={t("recipientPhonePlaceholder")}
                        {...register("recipientPhone")}
                      />
                      {Boolean(trimmedWatchedPhone) &&
                        /^(?:0|\+84)\d{9}$/.test(trimmedWatchedPhone) && (
                          <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                            <ShieldCheck className="size-3.5 text-primary" />
                            <span>{t("phoneDeclaredBadge")}</span>
                          </p>
                        )}
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t("recipientPrefillNote")}
                  </p>

                  {/* Save contact to account option */}
                  <div className="mt-3.5 rounded-lg border border-border/80 bg-muted/20 p-3.5 space-y-2">
                    <div className="flex items-start gap-2.5">
                      <Checkbox
                        checked={saveContactToAccount}
                        id="checkout-save-contact"
                        onCheckedChange={(checked) => {
                          setValue("saveContactToAccount", checked === true);
                        }}
                      />
                      <div className="space-y-1">
                        <label
                          className="flex cursor-pointer flex-wrap items-center gap-1.5 text-xs font-semibold text-foreground"
                          htmlFor="checkout-save-contact"
                        >
                          <span>{t("saveContactLabel")}</span>
                          {Boolean(trimmedWatchedPhone) &&
                            trimmedWatchedPhone !== trimmedUserPhone && (
                              <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary">
                                {trimmedUserPhone
                                  ? t("saveContactUpdateFromTo", {
                                      from: trimmedUserPhone,
                                      to: trimmedWatchedPhone,
                                    })
                                  : t("saveContactUpdatePhone", {
                                      phone: trimmedWatchedPhone,
                                    })}
                              </span>
                            )}
                        </label>
                        <p className="text-[11px] leading-relaxed text-muted-foreground">
                          {t("saveContactNote")}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4">
                  <TextareaField
                    error={errors.deliveryNote?.message}
                    id="checkout-pickup-note"
                    label={t("pickupNoteLabel")}
                    maxLength={500}
                    placeholder={t("pickupNotePlaceholder")}
                    {...register("deliveryNote")}
                  />
                </div>
              </section>
            )}

            {/* Refund Bank Account Section */}
            <section className="rounded-lg border border-border bg-background p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">
                    {t("refundAccountHeading")}
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t("refundAccountSubheading")}
                  </p>
                </div>
                <Button
                  disabled={
                    addressActionsDisabled ||
                    !bankAccounts ||
                    bankAccountsQuery.isError ||
                    bankAccounts.length >= MAX_BANK_ACCOUNTS
                  }
                  onClick={() => setCreatingBankAccount(true)}
                  size="sm"
                  type="button"
                  variant="secondary"
                >
                  <Plus className="size-4" /> {t("addBankAccount")}
                </Button>
              </div>
              {bankAccountsLoadError ? (
                <ErrorState
                  action={
                    <Button
                      disabled={bankAccountsQuery.isFetching}
                      onClick={() => void bankAccountsQuery.refetch()}
                      size="sm"
                      type="button"
                    >
                      {t("retry")}
                    </Button>
                  }
                  className="min-h-56"
                  description={t("bankErrorDescription")}
                  title={t("bankErrorTitle")}
                />
              ) : bankAccounts?.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  {t("noBankAccounts")}
                </p>
              ) : bankAccounts ? (
                <Controller
                  control={control}
                  name="bankAccountId"
                  render={({ field }) => (
                    <RadioGroup
                      aria-label={t("refundAccountHeading")}
                      className="mt-4 max-h-72 overflow-y-auto"
                      disabled={addressActionsDisabled}
                      onValueChange={field.onChange}
                      value={field.value}
                    >
                      {orderedBankAccounts.map((account) => (
                        <div
                          className="flex flex-col gap-2 rounded border border-border p-3 data-[selected=true]:border-primary sm:flex-row sm:items-start sm:gap-3"
                          data-selected={field.value === account.id}
                          key={account.id}
                        >
                          <label
                            className="flex min-w-0 flex-1 cursor-pointer items-start gap-3"
                            htmlFor={`checkout-bank-account-${account.id}`}
                          >
                            <RadioGroupItem
                              aria-label={t("selectBankAccountAria", {
                                bank: account.bankCode ?? "",
                                holder: account.accountHolderName ?? "",
                              })}
                              className="mt-1"
                              id={`checkout-bank-account-${account.id}`}
                              value={account.id}
                            />
                            <Landmark
                              aria-hidden="true"
                              className="mt-0.5 size-4 shrink-0 text-primary"
                            />
                            <span className="min-w-0 text-sm">
                              <span className="flex flex-wrap items-center gap-x-2">
                                <strong>
                                  {account.bankCode || t("bankFallback")}
                                </strong>
                                <span className="font-mono text-muted-foreground">
                                  {account.accountNumber}
                                </span>
                                {account.isDefault && (
                                  <span className="text-xs text-primary font-medium">
                                    {t("defaultBadge")}
                                  </span>
                                )}
                              </span>
                              <span className="mt-1 block font-medium uppercase text-muted-foreground">
                                {account.accountHolderName}
                              </span>
                            </span>
                          </label>
                          <div className="flex shrink-0 justify-end gap-1">
                            <Button
                              aria-label={t("editBankAccountAria", {
                                bank: account.bankCode ?? "",
                                holder: account.accountHolderName ?? "",
                              })}
                              disabled={addressActionsDisabled}
                              onClick={() => setEditingBankAccount(account)}
                              size="sm"
                              type="button"
                              variant="secondary"
                            >
                              <Pencil
                                aria-hidden="true"
                                className="size-3.5"
                              />{" "}
                              {t("edit")}
                            </Button>
                            <Button
                              aria-label={t("deleteBankAccountAria", {
                                bank: account.bankCode ?? "",
                                holder: account.accountHolderName ?? "",
                              })}
                              className="text-error hover:text-error"
                              disabled={addressActionsDisabled}
                              onClick={() => setDeletingBankAccount(account)}
                              size="sm"
                              type="button"
                              variant="secondary"
                            >
                              <Trash2
                                aria-hidden="true"
                                className="size-3.5"
                              />{" "}
                              {t("delete")}
                            </Button>
                          </div>
                        </div>
                      ))}
                    </RadioGroup>
                  )}
                />
              ) : null}
              {errors.bankAccountId && (
                <p className="mt-2 text-xs text-error" role="alert">
                  {errors.bankAccountId.message}
                </p>
              )}
            </section>
          </div>

          {/* Breakdown Aside */}
          <aside className="min-w-0 rounded-lg border border-border bg-background p-4 shadow-sm sm:p-6 lg:sticky lg:top-[calc(var(--site-header-height,0px)+1.5rem)]">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                {t("orderSummaryHeading")}
              </h2>
              {isPreviewLoading && (
                <LoaderCircle className="size-4 animate-spin text-primary" />
              )}
            </div>

            {isCartMode ? (
              <div className="mt-4 max-h-72 divide-y divide-border/60 overflow-y-auto pr-1">
                {cartItems!.map((item) => (
                  <div
                    key={item.cartItemId}
                    className="flex gap-3 py-2.5 first:pt-0"
                  >
                    <div className="relative size-14 shrink-0 overflow-hidden rounded border border-border bg-muted">
                      <ProductImage
                        compact
                        name={item.name}
                        role="thumbnail"
                        sizes="56px"
                        src={item.thumbnailUrl}
                      />
                    </div>
                    <div className="min-w-0 flex-1 text-xs">
                      <p className="font-semibold line-clamp-1">{item.name}</p>
                      <p className="mt-0.5 text-muted-foreground">
                        {t("itemQuantityAndDays", {
                          quantity: item.quantity,
                          days: getRentalDayCount(
                            item.expectedStartDate,
                            item.expectedEndDate,
                          ),
                        })}
                      </p>
                      <p className="text-muted-foreground">
                        {formatIsoRentalDate(
                          item.expectedStartDate,
                          locale,
                          t("notSelected"),
                        )}{" "}
                        –{" "}
                        {formatIsoRentalDate(
                          item.expectedEndDate,
                          locale,
                          t("notSelected"),
                        )}
                      </p>
                      <p className="mt-0.5 font-semibold text-primary">
                        {formatRate(
                          item.estimatedRentalAmount,
                          item.currency,
                          intlLocale,
                        )}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-4 flex gap-3">
                <div className="relative size-20 shrink-0 overflow-hidden rounded border border-border">
                  <ProductImage
                    compact
                    name={name}
                    role="thumbnail"
                    sizes="80px"
                    src={product?.thumbnailUrl ?? null}
                  />
                </div>
                <div className="min-w-0 text-sm">
                  <p className="font-semibold">{name}</p>
                  {selection ? (
                    <>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t("itemQuantityAndDays", {
                          quantity: selection.quantity,
                          days: getRentalDayCount(
                            selection.expectedStartDate,
                            selection.expectedEndDate,
                          ),
                        })}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatIsoRentalDate(
                          selection.expectedStartDate,
                          locale,
                          t("notSelected"),
                        )}{" "}
                        –{" "}
                        {formatIsoRentalDate(
                          selection.expectedEndDate,
                          locale,
                          t("notSelected"),
                        )}
                      </p>
                      <div className="mt-3 space-y-1.5">
                        <label
                          className="block text-xs font-medium"
                          htmlFor="checkout-quantity"
                        >
                          {t("rentalQuantityLabel")}
                        </label>
                        <div className="flex items-center gap-1">
                          <Button
                            aria-label={t("decreaseQuantityAria")}
                            className="size-11 shrink-0 p-0 md:size-8"
                            disabled={
                              quantityEditingDisabled || selection.quantity <= 1
                            }
                            onClick={() =>
                              changeQuantity(String(selection.quantity - 1))
                            }
                            type="button"
                            variant="secondary"
                          >
                            <Minus className="size-3.5" />
                          </Button>
                          <Input
                            aria-describedby="checkout-quantity-hint"
                            aria-invalid={Boolean(quantityError)}
                            className="h-11 w-16 px-1 text-center md:h-8 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                            disabled={quantityEditingDisabled}
                            id="checkout-quantity"
                            inputMode="numeric"
                            min={1}
                            max={maxQuantity}
                            onChange={(event) =>
                              changeQuantity(event.target.value)
                            }
                            onKeyDown={(event) => {
                              if (event.key === "Enter") event.preventDefault();
                            }}
                            required
                            step={1}
                            type="number"
                            value={quantityInput}
                          />
                          <Button
                            aria-label={t("increaseQuantityAria")}
                            className="size-11 shrink-0 p-0 md:size-8"
                            disabled={
                              quantityEditingDisabled ||
                              selection.quantity >= maxQuantity
                            }
                            onClick={() =>
                              changeQuantity(String(selection.quantity + 1))
                            }
                            type="button"
                            variant="secondary"
                          >
                            <Plus className="size-3.5" />
                          </Button>
                        </div>
                        <p
                          className={cn(
                            "text-xs",
                            quantityError
                              ? "text-error"
                              : "text-muted-foreground",
                          )}
                          id="checkout-quantity-hint"
                          role={quantityError ? "alert" : undefined}
                        >
                          {quantityError ||
                            t("maxQuantityHint", { max: maxQuantity })}
                        </p>
                      </div>
                    </>
                  ) : null}
                </div>
              </div>
            )}

            <Separator className="my-4" />

            <dl className="space-y-2.5 text-sm">
              <div className="flex justify-between gap-3 text-xs sm:text-sm">
                <dt className="text-muted-foreground">
                  {isCartMode
                    ? t("rentalFeeCart", { count: cartItems!.length })
                    : t("rentalFeeSingle")}
                </dt>
                <dd className="font-medium">{price(displayRentalAmount)}</dd>
              </div>
              <div className="flex justify-between gap-3 text-xs sm:text-sm">
                <dt className="text-muted-foreground">{t("depositFee")}</dt>
                <dd className="font-medium">{price(displayDepositAmount)}</dd>
              </div>
              <div className="flex justify-between gap-3 text-xs sm:text-sm">
                <dt className="text-muted-foreground">{t("deliveryFee")}</dt>
                <dd className="font-medium">
                  {deliveryMethod === "Pickup"
                    ? t("zeroAtWarehouse")
                    : isPreviewLoading
                      ? t("calculating")
                      : displayDeliveryFee > 0
                        ? price(displayDeliveryFee)
                        : t("zeroFee")}
                </dd>
              </div>
              <div className="flex justify-between gap-3 text-xs sm:text-sm">
                <dt className="text-muted-foreground">{t("returnFee")}</dt>
                <dd className="font-medium">
                  {deliveryMethod === "Pickup" || returnMethod === "Pickup"
                    ? t("zeroAtWarehouse")
                    : isPreviewLoading
                      ? t("calculating")
                      : displayReturnFee > 0
                        ? price(displayReturnFee)
                        : t("zeroFee")}
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-border pt-3 font-semibold">
                <dt>{t("totalPayment")}</dt>
                <dd className="ml-auto text-right text-lg text-primary">
                  {price(displayTotalAmount)}
                </dd>
              </div>
            </dl>

            {previewError && (
              <p className="mt-2 text-xs text-error">{previewError}</p>
            )}

            <p className="mt-3 text-xs leading-5 text-muted-foreground">
              {t("realtimeQuoteNote")}
            </p>

            <Controller
              control={control}
              name="termsAccepted"
              render={({ field }) => (
                <div className="mt-5 flex items-start gap-2">
                  <Checkbox
                    checked={field.value}
                    className="mt-0.5"
                    id="checkout-terms"
                    onBlur={field.onBlur}
                    onCheckedChange={(checked) =>
                      field.onChange(checked === true)
                    }
                    ref={field.ref}
                  />
                  <label
                    className="cursor-pointer text-sm leading-5"
                    htmlFor="checkout-terms"
                  >
                    {t("termsPrefix")}{" "}
                    <Link
                      className="font-medium text-primary underline underline-offset-2 hover:text-primary/80"
                      href="/rental-policy"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {t("termsLink")}
                      <span className="sr-only"> {t("opensInNewTab")}</span>
                    </Link>
                    .
                  </label>
                </div>
              )}
            />
            {errors.termsAccepted && (
              <p className="mt-1 text-xs text-error" role="alert">
                {errors.termsAccepted.message}
              </p>
            )}

            <div className="mt-4 rounded-lg border border-primary/20 bg-primary/5 p-3.5 text-xs text-muted-foreground space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-primary">
                <Clock className="size-3.5" />
                <span>{t("approvalProcessTitle")}</span>
              </div>
              <p>
                {t("approvalStatusLinePrefix")}{" "}
                <strong>{t("approvalStatusQuoted")}</strong>.
              </p>
              <p>
                {t("approvalWindowPrefix")}{" "}
                <strong>{t("approvalWindowHours")}</strong>{" "}
                {t("approvalWindowSuffix")}
              </p>
            </div>

            <Button
              className="mt-5 w-full"
              disabled={
                mutation.isPending ||
                isSubmitAccepted ||
                Boolean(operationId) ||
                isPreviewLoading ||
                Boolean(quantityError || previewError) ||
                !preview ||
                (deliveryMethod === "Delivery" &&
                  (addressesQuery.isError ||
                    !addresses?.length ||
                    !selectedAddressId))
              }
              type="submit"
            >
              {mutation.isPending || isSubmitAccepted || operationId
                ? t("submitting")
                : t("submitButton")}
            </Button>
            <Button asChild className="mt-2 w-full" variant="secondary">
              <Link href={product ? `/products/${product.id}` : "/cart"}>
                <ArrowLeft className="size-4" />{" "}
                {product ? t("backToProduct") : t("backToCart")}
              </Link>
            </Button>
          </aside>
        </form>
      </Container>

      {creatingAddress && (
        <AddressCreateDialog
          isFirstAddress={addresses?.length === 0}
          onChanged={handleAddressCreated}
          onClose={() => setCreatingAddress(false)}
        />
      )}
      {editingAddress && (
        <AddressEditDialog
          address={editingAddress}
          onChanged={invalidateAddresses}
          onClose={() => setEditingAddress(null)}
        />
      )}
      {deletingAddress && (
        <AddressDeleteDialog
          address={deletingAddress}
          onChanged={invalidateAddresses}
          onClose={() => setDeletingAddress(null)}
        />
      )}
      {creatingBankAccount && (
        <BankAccountCreateDialog
          isFirstAccount={bankAccounts?.length === 0}
          onChanged={handleBankAccountCreated}
          onClose={() => setCreatingBankAccount(false)}
        />
      )}
      {deletingBankAccount && (
        <BankAccountDeleteDialog
          account={deletingBankAccount}
          onChanged={invalidateBankAccounts}
          onClose={() => setDeletingBankAccount(null)}
        />
      )}
      {editingBankAccount && (
        <BankAccountEditDialog
          account={editingBankAccount}
          onChanged={invalidateBankAccounts}
          onClose={() => setEditingBankAccount(null)}
        />
      )}
    </div>
  );
}
