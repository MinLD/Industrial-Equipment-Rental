import type { WarehouseArea } from "@/types/inventory";

export type RentalCartLineStatus =
  | "AVAILABLE"
  | "INSUFFICIENT_QUANTITY"
  | "UNAVAILABLE"
  | "LISTING_DISABLED"
  | "VALIDATION_FAILED"
  | "DATE_PASSED";

export type RentalCartItemInteractionStatus =
  | "ENABLED"
  | "DISABLED_EDITABLE"
  | "DISABLED_READ_ONLY";

export type AddCartItem = {
  equipmentListingId: string;
  quantity: number;
  expectedStartDate: string;
  expectedEndDate: string;
};

export type CartItem = AddCartItem & {
  cartItemId: string;
  name: string;
  thumbnailUrl: string | null;
  currency: string;
  currentDailyRate: number | null;
  currentDeposit: number | null;
  estimatedRentalAmount: number | null;
  status: RentalCartLineStatus | string;
  interactionStatus?: RentalCartItemInteractionStatus;
  message: string | null;
  availableQuantity?: number;
  mergeIdempotencyKey?: string;
  pendingSync?: boolean;
  supplierId?: string | null;
  supplierName?: string | null;
  warehouseArea?: WarehouseArea | null;
  warehouseAddress?: string | null;
};

export type RentalCartLine = AddCartItem & {
  cartItemId: string;
  currentDailyRate: number | null;
  currentDeposit: number | null;
  estimatedRentalAmount: number | null;
  currentPriceVersion: string | null;
  status: RentalCartLineStatus | string;
  interactionStatus?: RentalCartItemInteractionStatus;
  message: string | null;
  supplierId?: string | null;
  supplierName?: string | null;
  warehouseArea?: WarehouseArea | null;
  warehouseAddress?: string | null;
};

export type RentalCartResponse = {
  cartId: string | null;
  items: RentalCartLine[] | null;
};

export type CartItemSnapshot = {
  name: string;
  thumbnailUrl: string | null;
  currency: string;
  dailyRate: number | null;
  depositAmount: number | null;
  availableQuantity?: number;
  supplierId?: string | null;
  supplierName?: string | null;
};
