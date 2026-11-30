import { NextResponse } from "next/server";

import { getLocaleFromCookieHeader, pickLocaleText } from "@/i18n/pure";
import {
  mockRequestPasswordReset,
  MockApiError,
} from "@/mocks/auth/password-reset";
import type { RequestPasswordResetRequest } from "@/types/auth";

export async function POST(request: Request) {
  const locale = getLocaleFromCookieHeader(request.headers.get("cookie"));
  try {
    const body = (await request.json()) as RequestPasswordResetRequest;
    const response = await mockRequestPasswordReset(body);

    return NextResponse.json(response);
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
          "Không thể gửi mã xác thực.",
          "Unable to send verification code.",
          locale,
        ),
      },
      { status: 500 },
    );
  }
}
