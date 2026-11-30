import "server-only";

import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { API_ENDPOINTS } from "@/config/api-endpoints";
import { handleMockRental } from "@/app/api/mock/rental/mock-handler";
import { pickLocaleText } from "@/i18n/pure";
import { getServerLocale } from "@/i18n/server-locale";
import { serverApiJson } from "@/services/server-api";
import type { CartItem, RentalCartResponse } from "@/types/cart";
import type { PublicEquipmentListingDetail } from "@/types/inventory";
import { getEquipmentListingName } from "@/utils/inventory";
import { getProductThumbnailSrc } from "@/utils/product-image";

async function getCartResponse(): Promise<RentalCartResponse> {
  const locale = await getServerLocale();
  const cartError = pickLocaleText(
    "Không thể tải giỏ hàng.",
    "Unable to load cart.",
    locale,
  );
  if (process.env.NEXT_PUBLIC_MOCK_RENTAL_API === "true") {
    const cookieHeader = (await cookies()).toString();
    const request = new NextRequest("http://localhost/api/mock/rental/cart", {
      headers: cookieHeader ? { cookie: cookieHeader } : undefined,
    });
    const response = await handleMockRental(request, "/api/v1/rental/cart");
    if (!response.ok) throw new Error(cartError);
    return (await response.json()) as RentalCartResponse;
  }

  return serverApiJson<RentalCartResponse>(
    API_ENDPOINTS.backend.rental.cart,
    cartError,
  );
}

export async function getRentalCartForServer(): Promise<CartItem[] | null> {
  try {
    const locale = await getServerLocale();
    const cart = await getCartResponse();
    const details = new Map<string, Promise<PublicEquipmentListingDetail | null>>();

    return await Promise.all(
      (cart?.items ?? []).map(async (line) => {
        let detail = details.get(line.equipmentListingId);
        if (!detail) {
          detail = serverApiJson<PublicEquipmentListingDetail>(
            API_ENDPOINTS.backend.inventory.equipmentListings.publicDetail(
              line.equipmentListingId,
            ),
            pickLocaleText(
              "Không thể tải thông tin thiết bị.",
              "Unable to load equipment details.",
              locale,
            ),
          ).catch(() => null);
          details.set(line.equipmentListingId, detail);
        }
        const product = await detail;
        return {
          ...line,
          name: product
            ? getEquipmentListingName(product, locale)
            : pickLocaleText(
                "Thiết bị không còn hiển thị",
                "Equipment no longer available",
                locale,
              ),
          thumbnailUrl: product ? getProductThumbnailSrc(product) : null,
          currency: product?.rentalRate?.currency || "VND",
          supplierId: line.supplierId ?? product?.organizationId ?? null,
          supplierName: line.supplierName ?? product?.organizationName ?? null,
          warehouseArea: line.warehouseArea ?? product?.warehouseArea ?? null,
          warehouseAddress: line.warehouseAddress ?? product?.warehouseAddress ?? null,
        };
      }),
    );
  } catch {
    // Let the client provider retry if the server-side request is unavailable.
    return null;
  }
}
