"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { BuyNowCheckout } from "@/components/checkout/buy-now-checkout";
import { PartnerView } from "@/components/partner/partner-view";
import { ProductRentalPanel } from "@/components/products/detail/product-rental-panel";
import { CartProvider } from "@/providers/cart-provider";
import { QueryProvider } from "@/providers/query-provider";
import { executeSaveContact } from "@/services/checkout-contact-service";
import type { PublicEquipmentListingDetail } from "@/types/inventory";
import type { RenterAddress } from "@/types/renter-address";
import type { RenterBankAccount } from "@/types/renter-bank-account";
import type { BuyNowSelection } from "@/types/checkout";
import { getTodayRentalDate } from "@/utils/product-detail";
import { getProfileCompletion } from "@/utils/profile-completion";

const emptySubscribe = () => () => {};

const MOCK_ADDRESSES: RenterAddress[] = [
  {
    id: "addr-hn-1",
    recipientName: "Nguyen Van A",
    recipientPhone: "0901234567",
    province: "Thành phố Hà Nội",
    provinceCode: "01",
    wardCode: "00025",
    addressDetail: "123 Kim Mã, Phường Giảng Võ",
    isDefault: true,
  },
  {
    id: "addr-dn-2",
    recipientName: "Nguyen Van A",
    recipientPhone: "0901234567",
    province: "Thành phố Đà Nẵng",
    provinceCode: "48",
    wardCode: "20198",
    addressDetail: "456 Trần Phú, Quận Hải Châu",
    isDefault: false,
  },
];

const MOCK_BANK_ACCOUNTS: RenterBankAccount[] = [
  {
    id: "bank-1",
    bankCode: "VCB",
    accountNumber: "1234567890",
    accountHolderName: "NGUYEN VAN A",
    isDefault: true,
  },
];

const MOCK_PRODUCT: PublicEquipmentListingDetail = {
  id: "listing-1",
  equipmentTypeId: "type-1",
  brandId: "brand-1",
  name: "Máy ủi Komatsu D31P",
  description: "Máy ủi Komatsu hoạt động tốt, bền bỉ trên mọi công trình.",
  model: "D31P",
  manufactureYear: 2022,
  schemaVersion: 1,
  specValues: {},
  media: [],
  thumbnailUrl: null,
  totalQuantity: 5,
  availableQuantity: 5,
  depositAmount: 5_000_000,
  rentalRate: {
    dailyRate: 1_500_000,
    weeklyRate: null,
    monthlyRate: null,
    currency: "VND",
  },
  warehouseArea: {
    provinceCode: "01",
    provinceName: "Thành phố Hà Nội",
    wardCode: "00025",
    wardName: "Phường Giảng Võ",
  },
  organizationId: "sup-1",
  organizationName: "Nhà cung cấp Komatsu",
};

const MOCK_SELECTION: BuyNowSelection = {
  equipmentListingId: "listing-1",
  quantity: 1,
  expectedStartDate: "2026-11-20",
  expectedEndDate: "2026-11-25",
};

export function TestCheckoutHarnessClient() {
  const isHydrated = useSyncExternalStore(emptySubscribe, () => true, () => false);

  useEffect(() => {
    (window as unknown as { __executeSaveContact?: typeof executeSaveContact }).__executeSaveContact = executeSaveContact;
  }, []);
  const searchParams = useSearchParams();
  if (searchParams.get("view") === "product") {
    const isAuthenticated = searchParams.get("guest") !== "true";
    return (
      <QueryProvider>
        <CartProvider initialItems={[]} userId={isAuthenticated ? "user-1" : null}>
          <ProductRentalPanel
            depositAmount={MOCK_PRODUCT.depositAmount}
            isAuthenticated={isAuthenticated}
            listingId="0194eb8f-1111-7000-8000-000000000001"
            name={MOCK_PRODUCT.name ?? "Máy ủi Komatsu D31P"}
            rentalRate={MOCK_PRODUCT.rentalRate}
            thumbnailUrl={MOCK_PRODUCT.thumbnailUrl}
            today={getTodayRentalDate()}
            totalQuantity={MOCK_PRODUCT.totalQuantity}
          />
        </CartProvider>
      </QueryProvider>
    );
  }
  if (searchParams.get("view") === "partner") {
    return (
      <QueryProvider>
        <PartnerView
          initialOrganization={null}
          profileCompletion={getProfileCompletion({
            isProfileCompleted: searchParams.get("complete") === "true",
            maskedCitizenId: "********1234",
            dateOfBirth: "1990-01-01",
            phoneNumber: "0901234567",
          })}
        />
      </QueryProvider>
    );
  }

  return (
    <QueryProvider>
      <div data-hydrated={isHydrated ? "true" : "false"} data-testid="test-checkout-harness">
        <BuyNowCheckout
          addresses={MOCK_ADDRESSES}
          addressesError={null}
          bankAccounts={MOCK_BANK_ACCOUNTS}
          bankAccountsError={null}
          depositAmount={5_000_000}
          estimate={{
            lines: [],
            unitTotal: 7_500_000,
            total: 7_500_000,
          }}
          product={MOCK_PRODUCT}
          selection={MOCK_SELECTION}
          userFullName="Nguyen Van A"
          userId="user-1"
          userPhoneNumber="0901234567"
        />
      </div>
    </QueryProvider>
  );
}
