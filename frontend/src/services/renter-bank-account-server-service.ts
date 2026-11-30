import "server-only";

import { API_ENDPOINTS } from "@/config/api-endpoints";
import { pickLocaleText } from "@/i18n/pure";
import { getServerLocale } from "@/i18n/server-locale";
import { getResponseErrorMessage } from "@/services/api-error";
import { serverApi } from "@/services/server-api";
import type { RenterBankAccount } from "@/types/renter-bank-account";

export type InitialRenterBankAccounts = {
  bankAccounts: RenterBankAccount[] | null;
  error: string | null;
};

export async function getRenterBankAccountsForServer(): Promise<InitialRenterBankAccounts> {
  const locale = await getServerLocale();
  try {
    const response = await serverApi(API_ENDPOINTS.backend.rental.bankAccounts);

    if (response.status === 404) {
      return { bankAccounts: [], error: null };
    }

    if (!response.ok) {
      return {
        bankAccounts: null,
        error: await getResponseErrorMessage(
          response,
          pickLocaleText(
            "Không thể tải sổ tài khoản ngân hàng.",
            "Unable to load bank accounts.",
            locale,
          ),
        ),
      };
    }

    const accounts: unknown = await response.json();
    if (!Array.isArray(accounts)) {
      throw new Error(
        pickLocaleText(
          "Dữ liệu sổ tài khoản ngân hàng không hợp lệ.",
          "Invalid bank account data.",
          locale,
        ),
      );
    }

    return { bankAccounts: accounts as RenterBankAccount[], error: null };
  } catch {
    return {
      bankAccounts: null,
      error: pickLocaleText(
        "Không thể tải sổ tài khoản ngân hàng. Vui lòng thử lại.",
        "Unable to load bank accounts. Please try again.",
        locale,
      ),
    };
  }
}
