import { NextResponse } from "next/server";

import { API_ENDPOINTS } from "@/config/api-endpoints";
import { getAcceptLanguageHeader } from "@/i18n/locales";
import { getLocaleFromCookieHeader, pickLocaleText } from "@/i18n/pure";
import { setAuthCookies } from "@/services/auth-cookie";
import { buildBackendApiUrl } from "@/services/backend-api";
import type { FirebaseLoginResponse } from "@/types/auth";

export async function POST(request: Request) {
  const locale = getLocaleFromCookieHeader(request.headers.get("cookie"));
  let requestBody: unknown;

  try {
    requestBody = await request.json();
  } catch {
    return NextResponse.json(
      {
        detail: pickLocaleText(
          "Payload đăng nhập Firebase không hợp lệ.",
          "Invalid Firebase login payload.",
          locale,
        ),
      },
      { status: 400 },
    );
  }

  if (
    !requestBody ||
    typeof requestBody !== "object" ||
    !("idToken" in requestBody) ||
    typeof requestBody.idToken !== "string" ||
    !requestBody.idToken.trim()
  ) {
    return NextResponse.json(
      {
        detail: pickLocaleText(
          "Thiếu Firebase ID token.",
          "Missing Firebase ID token.",
          locale,
        ),
      },
      { status: 400 },
    );
  }

  const backendResponse = await fetch(
    buildBackendApiUrl(API_ENDPOINTS.backend.auth.firebaseLogin),
    {
      body: JSON.stringify({ idToken: requestBody.idToken }),
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "Accept-Language": getAcceptLanguageHeader(locale),
        "Content-Type": "application/json",
      },
      method: "POST",
    },
  );
  const responseHeaders = {
    "Cache-Control": "no-store",
    "Content-Type":
      backendResponse.headers.get("Content-Type") ?? "application/json",
  };

  if (!backendResponse.ok) {
    const responseBody = await backendResponse.text();

    return new NextResponse(responseBody || null, {
      headers: responseHeaders,
      status: backendResponse.status,
      statusText: backendResponse.statusText,
    });
  }

  const tokenPair = (await backendResponse.json()) as FirebaseLoginResponse;

  if (!tokenPair.accessToken || !tokenPair.refreshToken) {
    return NextResponse.json(
      {
        detail: pickLocaleText(
          "AuthService không trả đủ token đăng nhập.",
          "AuthService did not return complete login tokens.",
          locale,
        ),
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
        status: 502,
      },
    );
  }

  const response = NextResponse.json(
    {
      message: pickLocaleText(
        "Đăng nhập Firebase thành công.",
        "Firebase login successful.",
        locale,
      ),
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );

  setAuthCookies(response, tokenPair);

  return response;
}
