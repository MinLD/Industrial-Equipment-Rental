import "server-only";

import { API_ENDPOINTS } from "@/config/api-endpoints";
import { pickLocaleText } from "@/i18n/pure";
import { getServerLocale } from "@/i18n/server-locale";
import { getResponseErrorMessage } from "@/services/api-error";
import { serverApi } from "@/services/server-api";
import type { RenterAddress } from "@/types/renter-address";

export type InitialRenterAddresses = {
  addresses: RenterAddress[] | null;
  error: string | null;
};

export async function getRenterAddressesForServer(): Promise<InitialRenterAddresses> {
  const locale = await getServerLocale();
  try {
    const response = await serverApi(API_ENDPOINTS.backend.rental.addresses);

    if (response.status === 404) {
      return { addresses: [], error: null };
    }

    if (!response.ok) {
      return {
        addresses: null,
        error: await getResponseErrorMessage(
          response,
          pickLocaleText(
            "Không thể tải sổ địa chỉ.",
            "Unable to load address book.",
            locale,
          ),
        ),
      };
    }

    const addresses: unknown = await response.json();
    if (!Array.isArray(addresses)) {
      throw new Error(
        pickLocaleText(
          "Dữ liệu sổ địa chỉ không hợp lệ.",
          "Invalid address book data.",
          locale,
        ),
      );
    }

    return { addresses: addresses as RenterAddress[], error: null };
  } catch {
    return {
      addresses: null,
      error: pickLocaleText(
        "Không thể tải sổ địa chỉ. Vui lòng thử lại.",
        "Unable to load address book. Please try again.",
        locale,
      ),
    };
  }
}
