import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { BuyNowCheckout } from "@/components/checkout/buy-now-checkout";
import { ErrorState } from "@/components/error-state";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { QueryProvider } from "@/providers/query-provider";
import { getPublicEquipmentListing } from "@/services/queries/inventory-queries";
import { getRenterAddressesForServer } from "@/services/renter-address-server-service";
import { getRenterBankAccountsForServer } from "@/services/renter-bank-account-server-service";
import { getRentalCartForServer } from "@/services/rental-cart-server-service";
import { getCurrentUser } from "@/services/session-service";
import type { BuyNowSelection } from "@/types/checkout";
import { addDays, maxStartDate } from "@/utils/cart";
import { getRentalDayCount, getTodayRentalDate } from "@/utils/product-detail";
import { calculateRentalPrice } from "@/utils/rental-pricing";
import { withReturnTo } from "@/utils/return-to";

type CheckoutSearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined;
}

function parseSelection(params: CheckoutSearchParams): BuyNowSelection | null {
  const equipmentListingId = first(params.listingId);
  const quantity = Number(first(params.quantity));
  const expectedStartDate = first(params.from);
  const expectedEndDate = first(params.to);
  if (
    !equipmentListingId ||
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    !expectedStartDate ||
    !expectedEndDate
  )
    return null;
  return { equipmentListingId, quantity, expectedStartDate, expectedEndDate };
}

function CheckoutUnavailable({
  title,
  description,
  href,
  actionLabel,
}: {
  title: string;
  description: string;
  href: string;
  actionLabel: string;
}) {
  return (
    <Container className="py-12">
      <ErrorState
        action={
          <Button asChild>
            <Link href={href}>{actionLabel}</Link>
          </Button>
        }
        description={description}
        title={title}
      />
    </Container>
  );
}

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<CheckoutSearchParams>;
}) {
  const t = await getTranslations("checkout.page");
  if (process.env.RENTAL_CHECKOUT_ENABLED?.toLowerCase() === "false") {
    return (
      <CheckoutUnavailable
        title={t("pausedTitle")}
        description={t("pausedDescription")}
        href="/search"
        actionLabel={t("backToEquipment")}
      />
    );
  }
  const params = await searchParams;
  const cartItemIdsParam = first(params.cartItemIds) || first(params.items);

  if (cartItemIdsParam) {
    const targetIds = cartItemIdsParam
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
    const checkoutHref = `/checkout?cartItemIds=${encodeURIComponent(cartItemIdsParam)}`;
    const user = await getCurrentUser();
    if (!user) redirect(withReturnTo("/login", checkoutHref));

    const [cartItemsResult, addressResult, bankAccountsResult] =
      await Promise.all([
        getRentalCartForServer(),
        getRenterAddressesForServer(),
        getRenterBankAccountsForServer(),
      ]);

    const cartItems = (cartItemsResult ?? []).filter((item) =>
      targetIds.includes(item.cartItemId),
    );

    if (!cartItems.length) {
      return (
        <CheckoutUnavailable
          actionLabel={t("backToEquipment")}
          description={t("cartItemsMissing")}
          href="/cart"
          title={t("cannotContinueTitle")}
        />
      );
    }

    return (
      <QueryProvider>
        <BuyNowCheckout
          addresses={addressResult.addresses}
          addressesError={addressResult.error}
          bankAccounts={bankAccountsResult.bankAccounts}
          bankAccountsError={bankAccountsResult.error}
          cartItems={cartItems}
          termsVersion={process.env.RENTAL_TERMS_VERSION?.trim() || undefined}
          userFullName={user.fullName ?? ""}
          userId={user.id}
          userPhoneNumber={user.phoneNumber ?? ""}
        />
      </QueryProvider>
    );
  }

  const selection = parseSelection(params);
  if (!selection) {
    return (
      <CheckoutUnavailable
        actionLabel={t("backToEquipment")}
        description={t("invalidSelection")}
        href="/search"
        title={t("cannotContinueTitle")}
      />
    );
  }
  const query = new URLSearchParams({
    listingId: selection.equipmentListingId,
    quantity: String(selection.quantity),
    from: selection.expectedStartDate,
    to: selection.expectedEndDate,
  });
  const checkoutHref = `/checkout?${query}`;
  const user = await getCurrentUser();
  if (!user) redirect(withReturnTo("/login", checkoutHref));

  const today = getTodayRentalDate();
  const selectionDays = getRentalDayCount(
    selection.expectedStartDate,
    selection.expectedEndDate,
  );
  let invalidDates: string | null = null;
  if (
    !selection.equipmentListingId ||
    !Number.isSafeInteger(selection.quantity) ||
    selection.quantity < 1
  ) {
    invalidDates = t("validationInvalidQuantity");
  } else if (selection.expectedStartDate < addDays(today, 3)) {
    invalidDates = t("validationLeadTime");
  } else if (selection.expectedStartDate > maxStartDate(today)) {
    invalidDates = t("validationMaxStart");
  } else if (!selectionDays || selectionDays > 365) {
    invalidDates = t("validationInvalidDuration");
  }

  if (invalidDates) {
    return (
      <CheckoutUnavailable
        actionLabel={t("backToEquipment")}
        description={invalidDates}
        href={`/products/${encodeURIComponent(selection.equipmentListingId)}`}
        title={t("reselectDatesTitle")}
      />
    );
  }

  const [productResult, addressResult, bankAccountsResult] = await Promise.all([
    getPublicEquipmentListing(selection.equipmentListingId),
    getRenterAddressesForServer(),
    getRenterBankAccountsForServer(),
  ]);
  if (!productResult.success) {
    return (
      <CheckoutUnavailable
        actionLabel={t("backToEquipment")}
        description={t("productLoadError")}
        href={`/products/${encodeURIComponent(selection.equipmentListingId)}`}
        title={t("cannotPrepareTitle")}
      />
    );
  }

  const product = productResult.data;
  const estimate = calculateRentalPrice(
    getRentalDayCount(selection.expectedStartDate, selection.expectedEndDate),
    selection.quantity,
    product.rentalRate,
  );
  if (
    selection.quantity > product.availableQuantity ||
    !estimate ||
    product.depositAmount == null ||
    !Number.isFinite(product.depositAmount) ||
    product.depositAmount < 0
  ) {
    return (
      <CheckoutUnavailable
        actionLabel={t("backToEquipment")}
        description={t("priceOrQuantityChanged")}
        href={`/products/${encodeURIComponent(selection.equipmentListingId)}`}
        title={t("recheckEquipmentTitle")}
      />
    );
  }

  return (
    <QueryProvider>
      <BuyNowCheckout
        addresses={addressResult.addresses}
        addressesError={addressResult.error}
        bankAccounts={bankAccountsResult.bankAccounts}
        bankAccountsError={bankAccountsResult.error}
        depositAmount={product.depositAmount * selection.quantity}
        estimate={estimate}
        product={product}
        selection={selection}
        termsVersion={process.env.RENTAL_TERMS_VERSION?.trim() || undefined}
        userFullName={user.fullName ?? ""}
        userId={user.id}
        userPhoneNumber={user.phoneNumber ?? ""}
      />
    </QueryProvider>
  );
}
