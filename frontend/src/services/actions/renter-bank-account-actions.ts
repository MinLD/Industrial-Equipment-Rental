"use server";

import { revalidatePath } from "next/cache";

import { API_ENDPOINTS } from "@/config/api-endpoints";
import { pickLocaleText } from "@/i18n/pure";
import { getServerLocale } from "@/i18n/server-locale";
import { renterBankAccountSchema } from "@/lib/validations/renter-bank-account";
import { ApiInputError, type ApiResult } from "@/services/api-error";
import {
  serverApiJson,
  serverApiOk,
  serverApiResult,
} from "@/services/server-api";
import type {
  CreateRenterBankAccountRequest,
  RenterBankAccount,
  UpdateRenterBankAccountRequest,
} from "@/types/renter-bank-account";

const endpoints = API_ENDPOINTS.backend.rental;

export async function createRenterBankAccountAction(
  request: CreateRenterBankAccountRequest,
): Promise<ApiResult<RenterBankAccount>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const parsed = renterBankAccountSchema.safeParse(request);
    if (!parsed.success) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path.join(".");
        (fieldErrors[field] ??= []).push(issue.message);
      }
      throw new ApiInputError(
        pickLocaleText(
          "Vui lòng kiểm tra lại thông tin tài khoản ngân hàng.",
          "Please check your bank account details.",
          locale,
        ),
        fieldErrors,
      );
    }

    const created = await serverApiJson<RenterBankAccount>(
      endpoints.bankAccounts,
      pickLocaleText(
        "Không thể thêm tài khoản ngân hàng.",
        "Unable to add bank account.",
        locale,
      ),
      {
        method: "POST",
        json: parsed.data,
      },
    );

    revalidatePath("/account");
    revalidatePath("/own/account");
    return created;
  });
}

export async function deleteRenterBankAccountAction(
  id: string,
): Promise<ApiResult<void>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    await serverApiOk(
      endpoints.bankAccount(id),
      pickLocaleText(
        "Không thể xóa tài khoản ngân hàng.",
        "Unable to delete bank account.",
        locale,
      ),
      { method: "DELETE" },
    );
    revalidatePath("/account");
    revalidatePath("/own/account");
  });
}

export async function setDefaultRenterBankAccountAction(
  id: string,
): Promise<ApiResult<RenterBankAccount>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const result = await serverApiJson<RenterBankAccount>(
      endpoints.defaultBankAccount(id),
      pickLocaleText(
        "Không thể đặt làm tài khoản mặc định.",
        "Unable to set as default bank account.",
        locale,
      ),
      { method: "POST" },
    );
    revalidatePath("/account");
    revalidatePath("/own/account");
    return result;
  });
}

export async function updateRenterBankAccountAction(
  id: string,
  request: UpdateRenterBankAccountRequest,
): Promise<ApiResult<RenterBankAccount>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const parsed = renterBankAccountSchema.safeParse(request);
    if (!parsed.success) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path.join(".");
        (fieldErrors[field] ??= []).push(issue.message);
      }
      throw new ApiInputError(
        pickLocaleText(
          "Vui lòng kiểm tra lại thông tin tài khoản ngân hàng.",
          "Please check your bank account details.",
          locale,
        ),
        fieldErrors,
      );
    }

    const updated = await serverApiJson<RenterBankAccount>(
      endpoints.bankAccount(id),
      pickLocaleText(
        "Không thể cập nhật tài khoản ngân hàng.",
        "Unable to update bank account.",
        locale,
      ),
      {
        method: "PATCH",
        json: parsed.data,
      },
    );

    revalidatePath("/account");
    revalidatePath("/own/account");
    return updated;
  });
}
