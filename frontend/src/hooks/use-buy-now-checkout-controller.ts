"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import {
  buyNowCheckoutSchema,
  type BuyNowCheckoutInput,
  type BuyNowCheckoutValues,
} from "@/lib/validations/checkout";
import {
  executeSaveContact,
  type ContactSnapshot,
} from "@/services/checkout-contact-service";
import { getRenterAddresses } from "@/services/renter-address-service";
import { getRenterBankAccounts } from "@/services/renter-bank-account-service";
import {
  getCheckoutOperation,
  getCheckoutPreview,
  submitBuyNowCheckout,
} from "@/services/checkout-service";
import {
  getRenterOrderPayment,
  getRenterOrders,
} from "@/services/renter-order-service";
import { API_ENDPOINTS } from "@/config/api-endpoints";
import { getIntlLocale } from "@/i18n/locales";
import { authApiClientJson } from "@/services/api-client";
import { warehouseDeliveryPolicyResponseSchema } from "@/lib/validations/warehouse";
import { ApiError } from "@/services/api-error";
import type {
  BuyNowSelection,
  CheckoutPreviewResponse,
  CheckoutRequest,
  RenterOrderSummary,
} from "@/types/checkout";
import type { CartItem } from "@/types/cart";
import type { PublicEquipmentListingDetail } from "@/types/inventory";
import type { RenterAddress } from "@/types/renter-address";
import type { RenterBankAccount } from "@/types/renter-bank-account";
import type { RentalPriceEstimate } from "@/utils/rental-pricing";
import {
  areCheckoutContextsEqual,
  clearCheckoutAttempt,
  extractCheckoutContext,
  getCheckoutIdempotencyKey,
  getLegacyCheckoutAttempt,
  getPendingAttemptForDifferentContext,
  getStoredCheckoutAttempt,
  markCheckoutAttemptInFlight,
  markCheckoutAttemptIndeterminate,
  migrateLegacyCheckoutData,
  rememberCheckoutAttempt,
  CheckoutIndeterminateConflictError,
  type CheckoutIdempotencyAttempt,
  type LegacyCheckoutAttempt,
} from "@/utils/checkout-idempotency";
import {
  getCheckoutOperationRefetchInterval,
  getCheckoutOperationRetry,
  getCheckoutOperationRetryDelay,
  isCheckoutOperationTerminalFailure,
  normalizedOperationStatus,
} from "@/utils/checkout-operation-policy";

export type BuyNowCheckoutProps = {
  addresses: RenterAddress[] | null;
  addressesError: string | null;
  bankAccounts: RenterBankAccount[] | null;
  bankAccountsError: string | null;
  depositAmount?: number;
  estimate?: RentalPriceEstimate;
  product?: PublicEquipmentListingDetail;
  selection?: BuyNowSelection;
  termsVersion?: string;
  userId: string;
  cartItems?: CartItem[];
  userFullName?: string;
  userPhoneNumber?: string;
};

export function useBuyNowCheckoutController({
  addresses: initialAddresses,
  addressesError,
  bankAccounts: initialBankAccounts,
  bankAccountsError,
  depositAmount,
  estimate,
  product,
  selection: initialSelection,
  termsVersion,
  userId,
  cartItems,
  userFullName,
  userPhoneNumber,
}: BuyNowCheckoutProps) {
  const t = useTranslations("checkout.controller");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const router = useRouter();
  const queryClient = useQueryClient();
  const quantitySource = JSON.stringify([userId, initialSelection]);
  const [quantityEdit, setQuantityEdit] = useState<{
    source: string;
    input: string;
    quantity: number;
  } | null>(null);
  const currentQuantityEdit =
    quantityEdit?.source === quantitySource ? quantityEdit : null;
  const quantityInput =
    currentQuantityEdit?.input ?? String(initialSelection?.quantity ?? 1);
  const maxQuantity = Number.isFinite(product?.availableQuantity)
    ? Math.max(0, Math.floor(product!.availableQuantity))
    : 0;
  const parsedQuantity = Number(quantityInput);
  const quantityError =
    initialSelection &&
    (!Number.isSafeInteger(parsedQuantity) ||
      parsedQuantity < 1 ||
      parsedQuantity > maxQuantity)
      ? t("quantityRangeError", { max: maxQuantity })
      : null;
  const quantity = currentQuantityEdit?.quantity ?? initialSelection?.quantity;
  const selection = useMemo(
    () =>
      initialSelection
        ? { ...initialSelection, quantity: quantity ?? initialSelection.quantity }
        : undefined,
    [initialSelection, quantity],
  );
  const supplierId = product?.ownerUserId ?? cartItems?.[0]?.supplierId;
  const { data: pickupAvailable } = useQuery({
    queryKey: ["checkout-pickup-availability", supplierId],
    enabled: Boolean(supplierId),
    retry: false,
    queryFn: async () => {
      try {
        const response = await authApiClientJson<unknown>(
          API_ENDPOINTS.backend.inventory.warehouse.deliveryPolicy(supplierId!),
        );
        const policy = warehouseDeliveryPolicyResponseSchema.parse(response);
        return (
          policy.isPickupEnabled &&
          Boolean(
            policy.warehouseAddress?.addressDetail &&
              policy.warehouseAddress.provinceCode,
          )
        );
      } catch {
        return false;
      }
    },
  });
  const queryKey = ["renter-addresses", userId] as const;
  const addressesQuery = useQuery({
    queryKey,
    queryFn: getRenterAddresses,
    initialData: initialAddresses ?? undefined,
    staleTime: Infinity,
    retry: 1,
  });
  const addresses = addressesQuery.data;
  const initialDefault =
    initialAddresses?.find((address) => address.isDefault) ??
    initialAddresses?.[0];

  const bankAccountsQueryKey = ["renter-bank-accounts", userId] as const;
  const bankAccountsQuery = useQuery({
    queryKey: bankAccountsQueryKey,
    queryFn: getRenterBankAccounts,
    initialData: initialBankAccounts ?? undefined,
    staleTime: Infinity,
    retry: 1,
  });
  const bankAccounts = bankAccountsQuery.data;
  const initialDefaultBank =
    initialBankAccounts?.find((account) => account.isDefault) ??
    initialBankAccounts?.[0];

  const [creatingAddress, setCreatingAddress] = useState(false);
  const [editingAddress, setEditingAddress] = useState<RenterAddress | null>(
    null,
  );
  const [deletingAddress, setDeletingAddress] = useState<RenterAddress | null>(
    null,
  );
  const [creatingBankAccount, setCreatingBankAccount] = useState(false);
  const [deletingBankAccount, setDeletingBankAccount] =
    useState<RenterBankAccount | null>(null);
  const [editingBankAccount, setEditingBankAccount] =
    useState<RenterBankAccount | null>(null);
  const [pendingOrder, setPendingOrder] = useState<RenterOrderSummary | null>(
    null,
  );
  const currentContext = useMemo(
    () =>
      extractCheckoutContext(null, {
        selection,
        cartItems,
      }),
    [selection, cartItems],
  );

  const [operationId, setOperationId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const stored = getStoredCheckoutAttempt(userId, currentContext);
    if (stored?.reference?.kind === "operation") {
      return stored.reference.id;
    }
    return null;
  });

  const [otherAttempt, setOtherAttempt] =
    useState<CheckoutIdempotencyAttempt | null>(() => {
      if (typeof window === "undefined") return null;
      return getPendingAttemptForDifferentContext(userId, currentContext);
    });

  const [legacyAttempt, setLegacyAttempt] =
    useState<LegacyCheckoutAttempt | null>(() => {
      if (typeof window === "undefined") return null;
      return getLegacyCheckoutAttempt();
    });
  const [legacyReconcileError, setLegacyReconcileError] = useState<
    string | null
  >(null);
  const [isReconcilingLegacy, setIsReconcilingLegacy] = useState(false);
  const [indeterminateError, setIndeterminateError] = useState<string | null>(
    null,
  );

  // Preview and validation states
  const [preview, setPreview] = useState<CheckoutPreviewResponse | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [priceChangeWarning, setPriceChangeWarning] = useState<string | null>(
    null,
  );
  const previewRequestId = useRef(0);

  const idempotency = useRef<CheckoutIdempotencyAttempt | null>(null);

  // Adjust state during render when user or context changes (avoiding cascading setState in effect)
  const [prevUserAndContext, setPrevUserAndContext] = useState({
    userId,
    context: currentContext,
  });

  if (
    prevUserAndContext.userId !== userId ||
    !areCheckoutContextsEqual(prevUserAndContext.context, currentContext)
  ) {
    setPrevUserAndContext({ userId, context: currentContext });
    const stored = getStoredCheckoutAttempt(userId, currentContext);
    setOperationId(
      stored?.reference?.kind === "operation" ? stored.reference.id : null,
    );
    setOtherAttempt(
      getPendingAttemptForDifferentContext(userId, currentContext),
    );
    setLegacyAttempt(getLegacyCheckoutAttempt());
    setIndeterminateError(null);
  }

  // Synchronize in-memory attempt ref on mount or context / user change
  useEffect(() => {
    idempotency.current = getStoredCheckoutAttempt(userId, currentContext);
  }, [userId, currentContext]);

  // Run atomic legacy migration on mount
  useEffect(() => {
    let active = true;
    async function runMigration() {
      try {
        const res = await migrateLegacyCheckoutData(userId, {
          checkOperation: getCheckoutOperation,
          checkOrder: getRenterOrderPayment,
        });
        if (!active) return;
        if (res.migratedV1Attempt) {
          toast.success(t("legacyMigratedToast"));
          if (res.migratedV1Attempt.reference?.kind === "operation") {
            setOperationId(res.migratedV1Attempt.reference.id);
          } else if (res.migratedV1Attempt.reference?.kind === "order") {
            router.push(
              `/orders/${encodeURIComponent(res.migratedV1Attempt.reference.id)}`,
            );
          }
        }
        setLegacyAttempt(res.unresolvedV1Attempt);
      } catch {}
    }
    void runMigration();
    return () => {
      active = false;
    };
  }, [userId, router, t]);

  const mutation = useMutation({
    mutationFn: async (request: CheckoutRequest) => {
      const attempt = await getCheckoutIdempotencyKey(
        userId,
        request,
        idempotency.current,
        { selection, cartItems },
      );
      idempotency.current = attempt;
      markCheckoutAttemptInFlight(userId, attempt.id || attempt.key);
      return submitBuyNowCheckout(request, attempt.key);
    },
  });

  const operationQuery = useQuery({
    queryKey: ["checkout-operation", userId, operationId],
    queryFn: () => getCheckoutOperation(operationId!),
    enabled: Boolean(operationId),
    refetchInterval: (current) => getCheckoutOperationRefetchInterval(current),
    retry: (failureCount, error) =>
      getCheckoutOperationRetry(failureCount, error),
    retryDelay: (attemptIndex) => getCheckoutOperationRetryDelay(attemptIndex),
  });

  async function handleReconcileLegacyAttempt() {
    if (isReconcilingLegacy) return;
    setIsReconcilingLegacy(true);
    setLegacyReconcileError(null);
    try {
      const res = await migrateLegacyCheckoutData(userId, {
        checkOperation: getCheckoutOperation,
        checkOrder: getRenterOrderPayment,
      });
      if (res.migratedV1Attempt) {
        toast.success(t("legacyRecoveredToast"));
        if (res.migratedV1Attempt.reference?.kind === "operation") {
          setOperationId(res.migratedV1Attempt.reference.id);
        } else if (res.migratedV1Attempt.reference?.kind === "order") {
          router.push(
            `/orders/${encodeURIComponent(res.migratedV1Attempt.reference.id)}`,
          );
        }
        setLegacyAttempt(null);
        return;
      }
      if (res.unresolvedV1Attempt) {
        setLegacyAttempt(res.unresolvedV1Attempt);
        const refId =
          res.unresolvedV1Attempt.operationId ??
          res.unresolvedV1Attempt.key ??
          t("legacyRefFallback");
        setLegacyReconcileError(t("legacyVerifyError", { refId }));
      }
    } catch (err) {
      setLegacyReconcileError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : t("legacyReconcileError"),
      );
    } finally {
      setIsReconcilingLegacy(false);
    }
  }

  // Synchronous submit accepted state to prevent re-submissions while redirecting
  const isSubmitAcceptedRef = useRef(false);
  const [isSubmitAccepted, setIsSubmitAccepted] = useState(false);

  const cachedContact =
    typeof window !== "undefined"
      ? (() => {
          try {
            const raw = sessionStorage.getItem(`cached_user_contact_${userId}`);
            return raw
              ? (JSON.parse(raw) as {
                  fullName?: string;
                  phoneNumber?: string;
                })
              : null;
          } catch {
            return null;
          }
        })()
      : null;

  const initialRecipientName =
    userFullName ||
    cachedContact?.fullName ||
    initialDefault?.recipientName ||
    "";
  const initialRecipientPhone =
    userPhoneNumber ||
    cachedContact?.phoneNumber ||
    initialDefault?.recipientPhone ||
    "";

  const {
    control,
    formState: { errors },
    handleSubmit,
    register,
    setError,
    setValue,
    setFocus,
  } = useForm<BuyNowCheckoutInput, unknown, BuyNowCheckoutValues>({
    resolver: zodResolver(buyNowCheckoutSchema),
    defaultValues: {
      deliveryMethod: "Delivery",
      returnMethod: "Return",
      addressId: initialDefault?.id ?? "",
      recipientName: initialRecipientName,
      recipientPhone: initialRecipientPhone,
      deliveryNote: "",
      bankAccountId: initialDefaultBank?.id ?? "",
      termsAccepted: false,
      saveContactToAccount: false,
    },
  });

  const deliveryMethod = useWatch({ control, name: "deliveryMethod" });
  const returnMethod = useWatch({ control, name: "returnMethod" });
  const selectedAddressId = useWatch({ control, name: "addressId" });
  const selectedBankAccountId = useWatch({ control, name: "bankAccountId" });
  const watchedRecipientName = useWatch({ control, name: "recipientName" });
  const watchedRecipientPhone = useWatch({ control, name: "recipientPhone" });
  const saveContactToAccount = useWatch({
    control,
    name: "saveContactToAccount",
  });
  const trimmedWatchedPhone = watchedRecipientPhone?.trim() ?? "";
  const trimmedUserPhone = userPhoneNumber?.trim() ?? "";

  const orderedAddresses = [...(addresses ?? [])].sort(
    (a, b) => Number(b.isDefault) - Number(a.isDefault),
  );
  const orderedBankAccounts = [...(bankAccounts ?? [])].sort(
    (a, b) => Number(b.isDefault) - Number(a.isDefault),
  );

  const isCartMode = Boolean(cartItems && cartItems.length > 0);
  const name = isCartMode
    ? t("cartOrderName", { count: cartItems!.length })
    : product
      ? product.name?.trim() ||
        product.model?.trim() ||
        t("defaultEquipmentName")
      : t("defaultEquipmentName");
  const currency = isCartMode
    ? cartItems![0]?.currency || "VND"
    : product?.rentalRate?.currency ?? "VND";

  const effectiveRentalTotal = isCartMode
    ? cartItems!.reduce(
        (sum, item) => sum + (item.estimatedRentalAmount ?? 0),
        0,
      )
    : selection
      ? (estimate?.unitTotal ?? 0) * selection.quantity
      : (estimate?.total ?? 0);
  const effectiveDepositTotal = isCartMode
    ? cartItems!.reduce(
        (sum, item) => sum + (item.currentDeposit ?? 0) * item.quantity,
        0,
      )
    : selection
      ? (product?.depositAmount ?? 0) * selection.quantity
      : (depositAmount ?? 0);

  const price = (value: number) => {
    if (!Number.isFinite(value)) return "—";
    if (currency) {
      try {
        return new Intl.NumberFormat(intlLocale, {
          style: "currency",
          currency,
          currencyDisplay: "code",
        }).format(value);
      } catch {
        // Preserve non-ISO API currency code
      }
    }
    return `${new Intl.NumberFormat(intlLocale).format(value)}${currency ? ` ${currency}` : ""}`;
  };

  const addressLoadError = addressesQuery.error
    ? t("addressLoadError")
    : addresses === undefined
      ? addressesError
      : null;
  const bankAccountsLoadError = bankAccountsQuery.error
    ? t("bankAccountsLoadError")
    : bankAccounts === undefined
      ? bankAccountsError
      : null;

  const operation = operationQuery.data;
  const operationFailed = isCheckoutOperationTerminalFailure(operation?.status);
  const operationSucceededAndReady =
    normalizedOperationStatus(operation?.status) === "SUCCEEDED" &&
    Boolean(operation?.orderId) &&
    operation?.readyForPayment === true;

  // Only navigate to order payment when backend confirms readyForPayment
  useEffect(() => {
    if (operationSucceededAndReady && operation?.orderId) {
      clearCheckoutAttempt(userId, operationId);
      router.replace(`/orders/${encodeURIComponent(operation.orderId)}`);
    }
  }, [
    operation?.orderId,
    operationSucceededAndReady,
    operationId,
    router,
    userId,
  ]);

  useEffect(() => {
    if (
      addresses &&
      !addresses.some((address) => address.id === selectedAddressId)
    ) {
      const nextAddressId =
        addresses.find((address) => address.isDefault)?.id ??
        addresses[0]?.id ??
        "";
      if (nextAddressId !== selectedAddressId) {
        setValue("addressId", nextAddressId, { shouldValidate: true });
      }
    }
  }, [addresses, selectedAddressId, setValue]);

  useEffect(() => {
    if (
      bankAccounts &&
      !bankAccounts.some((account) => account.id === selectedBankAccountId)
    ) {
      const nextBankAccountId =
        bankAccounts.find((account) => account.isDefault)?.id ??
        bankAccounts[0]?.id ??
        "";
      if (nextBankAccountId !== selectedBankAccountId) {
        setValue("bankAccountId", nextBankAccountId, { shouldValidate: true });
      }
    }
  }, [bankAccounts, selectedBankAccountId, setValue]);

  // Load preview with race-condition protection (AbortController + requestId)
  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++previewRequestId.current;

    async function loadPreview() {
      if (
        quantityError ||
        (deliveryMethod === "Delivery" && !selectedAddressId)
      ) {
        setPreview(null);
        setIsPreviewLoading(false);
        setPreviewError(null);
        return;
      }

      setIsPreviewLoading(true);
      setPreviewError(null);

      const isPickup = deliveryMethod === "Pickup";
      const effectiveReturnMethod = isPickup
        ? "Pickup"
        : (returnMethod ?? "Return");

      const effectiveRecipientName = isPickup
        ? watchedRecipientName?.trim() ||
          userFullName?.trim() ||
          t("defaultRecipientName")
        : undefined;
      const effectiveRecipientPhone = isPickup
        ? watchedRecipientPhone?.trim() ||
          userPhoneNumber?.trim() ||
          "0900000000"
        : undefined;

      const request: CheckoutRequest = {
        ...(isCartMode
          ? { cartItemIds: cartItems!.map((i) => i.cartItemId) }
          : selection
            ? { buyNow: selection }
            : {}),
        deliveryMethod,
        returnMethod: effectiveReturnMethod,
        ...(isPickup
          ? {
              delivery: {
                recipientName: effectiveRecipientName,
                recipientPhone: effectiveRecipientPhone,
              },
            }
          : { addressId: selectedAddressId }),
        expectedTotalAmount: 0,
        termsAccepted: false,
      };

      try {
        const res = await getCheckoutPreview(request, controller.signal);
        if (requestId !== previewRequestId.current) return;
        setPreview(res);
        setPreviewError(null);
      } catch (err: unknown) {
        if (requestId !== previewRequestId.current) return;
        if (err instanceof Error && err.name === "AbortError") return;

        setPreviewError(
          err instanceof Error ? err.message : t("previewError"),
        );
      } finally {
        if (requestId === previewRequestId.current) {
          setIsPreviewLoading(false);
        }
      }
    }

    void loadPreview();

    return () => {
      controller.abort();
    };
  }, [
    deliveryMethod,
    returnMethod,
    selectedAddressId,
    selection,
    cartItems,
    isCartMode,
    watchedRecipientName,
    watchedRecipientPhone,
    userFullName,
    userPhoneNumber,
    quantityError,
    t,
  ]);

  const displayRentalAmount = preview
    ? preview.totalRentalAmount
    : effectiveRentalTotal;
  const displayDepositAmount = preview
    ? preview.totalDepositAmount
    : effectiveDepositTotal;
  const displayDeliveryFee = preview ? preview.deliveryFee : 0;
  const displayReturnFee = preview ? preview.returnFee : 0;
  const displayTotalAmount = preview
    ? preview.totalAmount
    : effectiveRentalTotal + effectiveDepositTotal;

  const addressActionsDisabled = mutation.isPending || Boolean(operationId);
  const quantityEditingDisabled =
    addressActionsDisabled ||
    isSubmitAccepted ||
    Boolean(otherAttempt || legacyAttempt || indeterminateError);

  function changeQuantity(input: string) {
    if (!initialSelection || quantityEditingDisabled) return;
    const next = Number(input);
    const valid = Number.isSafeInteger(next) && next >= 1 && next <= maxQuantity;
    setQuantityEdit({
      source: quantitySource,
      input,
      quantity: valid ? next : selection!.quantity,
    });
    if (valid && next === selection!.quantity && !quantityError) return;
    // Immediately invalidate the previous quote, before the preview effect runs.
    previewRequestId.current++;
    setPreview(null);
    setPreviewError(null);
    setPriceChangeWarning(null);
    setIsPreviewLoading(valid);
    if (valid) {
      const url = new URL(window.location.href);
      url.searchParams.set("quantity", String(next));
      window.history.replaceState(null, "", url);
    }
  }
  const invalidateAddresses = () => queryClient.invalidateQueries({ queryKey });
  const invalidateBankAccounts = () =>
    queryClient.invalidateQueries({ queryKey: bankAccountsQueryKey });

  function resetFailedOperation() {
    if (!operationFailed) return;
    clearCheckoutAttempt(userId, operationId);
    idempotency.current = null;
    setOperationId(null);
    mutation.reset();
  }

  async function handleAddressCreated() {
    await invalidateAddresses();
    const nextAddresses = queryClient.getQueryData<RenterAddress[]>(queryKey);
    const created = nextAddresses?.find(
      (address) => !addresses?.some((previous) => previous.id === address.id),
    );
    if (created) setValue("addressId", created.id, { shouldValidate: true });
  }

  async function handleBankAccountCreated() {
    await invalidateBankAccounts();
    const nextAccounts =
      queryClient.getQueryData<RenterBankAccount[]>(bankAccountsQueryKey);
    const created = nextAccounts?.find(
      (account) => !bankAccounts?.some((previous) => previous.id === account.id),
    );
    if (created)
      setValue("bankAccountId", created.id, { shouldValidate: true });
  }

  async function submit(values: BuyNowCheckoutValues) {
    if (mutation.isPending || isSubmitAcceptedRef.current) return;
    if (quantityError || isPreviewLoading || previewError || !preview) {
      toast.error(quantityError || previewError || t("waitForQuoteError"));
      return;
    }

    if (values.deliveryMethod === "Delivery") {
      if (
        addressesQuery.isError ||
        !addresses?.some((address) => address.id === values.addressId)
      ) {
        setError("addressId", {
          message: t("invalidAddressError"),
        });
        setFocus("addressId");
        return;
      }
    }

    if (values.deliveryMethod === "Pickup") {
      if (!values.recipientName?.trim()) {
        setError("recipientName", {
          message: t("recipientNameRequired"),
        });
        setFocus("recipientName");
        return;
      }
      if (
        !values.recipientPhone?.trim() ||
        !/^(?:0|\+84)\d{9}$/.test(values.recipientPhone.trim())
      ) {
        setError("recipientPhone", {
          message: t("recipientPhoneInvalid"),
        });
        setFocus("recipientPhone");
        return;
      }
    }

    if (
      bankAccountsQuery.isError ||
      !bankAccounts?.some((account) => account.id === values.bankAccountId)
    ) {
      setError("bankAccountId", {
        message: t("invalidBankAccountError"),
      });
      setFocus("bankAccountId");
      return;
    }

    const selectedBank = bankAccounts?.find(
      (account) => account.id === values.bankAccountId,
    );
    if (
      !selectedBank?.bankCode ||
      !selectedBank?.accountNumber ||
      !selectedBank?.accountHolderName
    ) {
      setError("bankAccountId", {
        message: t("incompleteBankAccountError"),
      });
      setFocus("bankAccountId");
      return;
    }

    const isPickup = values.deliveryMethod === "Pickup";
    const effectiveReturnMethod = isPickup
      ? "Pickup"
      : (values.returnMethod ?? "Return");

    const request: CheckoutRequest = {
      ...(isCartMode
        ? { cartItemIds: cartItems!.map((i) => i.cartItemId) }
        : selection
          ? { buyNow: selection }
          : {}),
      deliveryMethod: values.deliveryMethod,
      returnMethod: effectiveReturnMethod,
      ...(isPickup
        ? {
            delivery: {
              recipientName: values.recipientName.trim(),
              recipientPhone: values.recipientPhone.trim(),
              note: values.deliveryNote?.trim() || undefined,
            },
          }
        : {
            addressId: values.addressId,
            deliveryNote: values.deliveryNote?.trim() || undefined,
          }),
      refundAccount: {
        bankCode: selectedBank.bankCode,
        accountNumber: selectedBank.accountNumber,
        accountHolderName: selectedBank.accountHolderName,
      },
      expectedTotalAmount: displayTotalAmount,
      termsAccepted: true,
      ...(termsVersion ? { termsVersion } : {}),
    };

    try {
      const result = await mutation.mutateAsync(request);
      isSubmitAcceptedRef.current = true;
      setIsSubmitAccepted(true);

      if (isPickup && values.saveContactToAccount) {
        const snapshot: ContactSnapshot = {
          userId,
          fullName: values.recipientName.trim(),
          phoneNumber: values.recipientPhone.trim(),
        };
        void executeSaveContact(snapshot);
      }

      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      if (result.kind === "operation") {
        rememberCheckoutAttempt(
          userId,
          "operation",
          result.id,
          idempotency.current?.key,
        );
        setOperationId(result.id);
      } else {
        clearCheckoutAttempt(userId, idempotency.current?.key);
        router.push(`/orders/${encodeURIComponent(result.id)}`);
      }
    } catch (error) {
      if (error instanceof CheckoutIndeterminateConflictError) {
        setIndeterminateError(error.message);
        toast.error(error.message);
        return;
      }

      if (error instanceof ApiError) {
        if (error.status >= 500 && idempotency.current) {
          markCheckoutAttemptIndeterminate(
            userId,
            idempotency.current.id || idempotency.current.key,
          );
          setIndeterminateError(t("serverIndeterminateError"));
        }

        // Map field errors and focus first error field
        const fieldErrors = error.fieldErrors;
        if (fieldErrors && Object.keys(fieldErrors).length > 0) {
          let focused = false;
          const supportedFields = [
            "deliveryMethod",
            "returnMethod",
            "addressId",
            "recipientName",
            "recipientPhone",
            "deliveryNote",
            "bankAccountId",
            "termsAccepted",
          ] as const;
          type SupportedField = (typeof supportedFields)[number];

          for (const [key, msg] of Object.entries(fieldErrors)) {
            const rawName = key.includes(".") ? key.split(".").pop()! : key;
            const targetField = supportedFields.find((f) => f === rawName) as
              | SupportedField
              | undefined;
            if (targetField) {
              const message = Array.isArray(msg) ? (msg[0] ?? "") : msg;
              setError(targetField, { message });
              if (!focused) {
                setFocus(targetField);
                focused = true;
              }
            }
          }
        }

        // 409 Conflict / Price change handling
        if (error.status === 409 || error.code?.includes("PriceChanged")) {
          setPriceChangeWarning(t("priceChangedWarning"));
          try {
            const refreshedPreview = await getCheckoutPreview({
              ...request,
              expectedTotalAmount: 0,
            });
            setPreview(refreshedPreview);
          } catch {}

          try {
            const orders = await getRenterOrders("PENDING_PAYMENT");
            const existing = orders.items?.find(
              (order) => order.status === "PENDING_PAYMENT",
            );
            if (existing) {
              setPendingOrder(existing);
              toast.error(t("pendingOrderExistsToast"));
              return;
            }
          } catch {}

          toast.error(error.message || t("conflictFallbackToast"));
          return;
        }

        toast.error(error.message || t("submitErrorFallback"));
      } else {
        if (idempotency.current) {
          markCheckoutAttemptIndeterminate(
            userId,
            idempotency.current.id || idempotency.current.key,
          );
          setIndeterminateError(t("networkIndeterminateError"));
        }
        toast.error(
          error instanceof Error ? error.message : t("submitErrorFallback"),
        );
      }
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    return handleSubmit(submit, () => {
      toast.error(t("formValidationToast"));
    })(event);
  }

  return {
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
  };
}
