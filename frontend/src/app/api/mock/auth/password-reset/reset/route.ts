import { NextResponse } from "next/server";

import { getLocaleFromCookieHeader, pickLocaleText } from "@/i18n/pure";
import {
  mockResetPassword,
  MockApiError,
} from "@/mocks/auth/password-reset";
import type { ResetPasswordRequest } from "@/types/auth";

export async function POST(request: Request) {
  const locale = getLocaleFromCookieHeader(request.headers.get("cookie"));
  try {
    const body = (await request.json()) as ResetPasswordRequest;
    await mockResetPassword(body);

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof MockApiError) {
      return NextResponse.json(
        { detail: error.message },
        { status: error.status },
      );
    }

    return NextResponse.json(
      {
        detail: pickLocaleText(
          "Không thể cập nhật mật khẩu.",
          "Unable to update password.",
          locale,
        ),
      },
      { status: 500 },
    );
  }
}
