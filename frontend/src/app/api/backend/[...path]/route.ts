import { NextRequest, NextResponse } from "next/server";
import { API_ENDPOINTS } from "@/config/api-endpoints";
import { getWarehouseE2EResponse } from "@/mocks/warehouse-e2e";

import { getAcceptLanguageHeader } from "@/i18n/locales";
import { getLocaleFromCookieHeader, pickLocaleText } from "@/i18n/pure";
import { buildBackendApiUrl } from "@/services/backend-api";
import {
  clearAuthCookies,
  copyAuthCookies,
  mergeAuthCookiesIntoCookieHeader,
} from "@/services/auth-cookie";
import {
  isAuthRefreshEndpoint,
  refreshBackendSession,
} from "@/services/auth-refresh";

type BackendProxyContext = {
  params: Promise<{
    path: string[];
  }>;
};

const FORWARDED_REQUEST_HEADERS = [
  "accept",
  "accept-language",
  "content-type",
  "cookie",
  "Idempotency-Key",
  "if-match",
  "if-none-match",
  "range",
  "if-range",
  "x-expected-user-id",
];
const BODYLESS_RESPONSE_STATUSES = new Set([204, 205, 304]);
const MAX_PROXY_BODY_BYTES = 25 * 1024 * 1024; // 25 MiB
const DASHBOARD_UPSTREAM_TIMEOUT_MS = 10_000;
const DASHBOARD_READ_PATHS = new Set([
  API_ENDPOINTS.backend.analytics.overview(),
  API_ENDPOINTS.backend.analytics.revenue(),
  API_ENDPOINTS.backend.analytics.meOverview(),
  API_ENDPOINTS.backend.analytics.meRevenue(),
  API_ENDPOINTS.backend.inventory.statistics,
]);

function buildForwardedHeaders(request: NextRequest, cookieHeader?: string) {
  const headers = new Headers();

  for (const headerName of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(headerName);

    if (value) {
      headers.set(headerName, value);
    }
  }

  if (cookieHeader) {
    headers.set("cookie", cookieHeader);
  }

  if (!headers.has("accept-language")) {
    headers.set(
      "accept-language",
      getAcceptLanguageHeader(
        getLocaleFromCookieHeader(cookieHeader ?? request.headers.get("cookie")),
      ),
    );
  }

  return headers;
}

function createProxyResponse(
  backendResponse: Response,
  preventCaching = false,
) {
  const responseHeaders = new Headers();
  const contentType = backendResponse.headers.get("content-type");
  const etag = backendResponse.headers.get("etag");
  const location = backendResponse.headers.get("location");
  const acceptRanges = backendResponse.headers.get("accept-ranges");
  const contentRange = backendResponse.headers.get("content-range");
  const cacheControl = backendResponse.headers.get("cache-control");

  if (preventCaching) {
    responseHeaders.set("Cache-Control", "private, no-store");
  } else if (cacheControl) {
    responseHeaders.set("Cache-Control", cacheControl);
  }

  if (contentType) {
    responseHeaders.set("content-type", contentType);
  }

  if (etag) {
    responseHeaders.set("etag", etag);
  }

  if (location) {
    responseHeaders.set("location", location);
  }

  if (acceptRanges) {
    responseHeaders.set("accept-ranges", acceptRanges);
  }

  if (contentRange) {
    responseHeaders.set("content-range", contentRange);
  }

  if (BODYLESS_RESPONSE_STATUSES.has(backendResponse.status)) {
    return Promise.resolve(
      new NextResponse(null, {
        headers: responseHeaders,
        status: backendResponse.status,
        statusText: backendResponse.statusText,
      }),
    );
  }

  return backendResponse.arrayBuffer().then(
    (responseBody) =>
      new NextResponse(responseBody, {
        headers: responseHeaders,
        status: backendResponse.status,
        statusText: backendResponse.statusText,
      }),
  );
}

function waitForSessionRefresh(refresh: Promise<Response>, signal: AbortSignal) {
  // Other requests may be waiting for the same rotating-token refresh.
  return new Promise<Response>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    void refresh.then(
      (response) => {
        signal.removeEventListener("abort", abort);
        resolve(response);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", abort);
        reject(error);
      },
    );
    if (signal.aborted) abort();
  });
}

async function readBoundedRequestBody(
  request: NextRequest,
): Promise<{ buffer?: Uint8Array; error?: NextResponse }> {
  const locale = getLocaleFromCookieHeader(request.headers.get("cookie"));
  const payloadTooLargeDetail = pickLocaleText(
    "Dung lượng yêu cầu vượt quá giới hạn 25 MiB.",
    "Request payload exceeds the 25 MiB limit.",
    locale,
  );
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > MAX_PROXY_BODY_BYTES) {
      return {
        error: NextResponse.json(
          { code: "PAYLOAD_TOO_LARGE", detail: payloadTooLargeDetail },
          { status: 413, headers: { "Cache-Control": "private, no-store" } },
        ),
      };
    }
  }

  if (!request.body) {
    return {};
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > MAX_PROXY_BODY_BYTES) {
          return {
            error: NextResponse.json(
              { code: "PAYLOAD_TOO_LARGE", detail: payloadTooLargeDetail },
              { status: 413, headers: { "Cache-Control": "private, no-store" } },
            ),
          };
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  const result = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return { buffer: result };
}

async function forwardBackendRequest(
  request: NextRequest,
  backendPath: string,
  signal?: AbortSignal,
) {
  const isPrivateEndpoint =
    DASHBOARD_READ_PATHS.has(backendPath) ||
    backendPath === API_ENDPOINTS.backend.currentUser.citizenId ||
    /^\/api\/v1\/rental\/items\/[^/]+\/evidence\//.test(backendPath) ||
    backendPath.startsWith("/api/v1/reviews") ||
    backendPath.startsWith("/api/v1/media");

  const createResponse = (response: Response) =>
    createProxyResponse(response, isPrivateEndpoint);

  if (request.method === "GET") {
    const fixture = getWarehouseE2EResponse(backendPath, request.headers.get("cookie"));
    if (fixture) return createResponse(fixture);
  }

  const backendUrl = new URL(buildBackendApiUrl(backendPath));
  backendUrl.search = request.nextUrl.search;

  const hasRequestBody = !["GET", "HEAD"].includes(request.method);
  let body: Uint8Array | undefined;

  if (hasRequestBody) {
    const readResult = await readBoundedRequestBody(request);
    if (readResult.error) {
      return readResult.error;
    }
    body = readResult.buffer;
  }

  const requestBackend = (cookieHeader?: string) =>
    fetch(backendUrl, {
      body: body as unknown as BodyInit,
      cache: "no-store",
      headers: buildForwardedHeaders(request, cookieHeader),
      method: request.method,
      signal,
    });

  const backendResponse = await requestBackend();

  if (backendResponse.status !== 401 || isAuthRefreshEndpoint(backendPath)) {
    return createResponse(backendResponse);
  }

  const cookieHeader = request.headers.get("cookie");
  signal?.throwIfAborted();
  const refresh = refreshBackendSession(cookieHeader);
  const refreshResponse = signal ? await waitForSessionRefresh(refresh, signal) : await refresh;

  if (!refreshResponse.ok) {
    // A refresh outage must retain its actual status, not masquerade as an
    // expired session because the original protected request returned 401.
    const response = await createResponse(refreshResponse);

    if (refreshResponse.status === 401) {
      clearAuthCookies(response);
    }

    return response;
  }

  const retryResponse = await requestBackend(
    mergeAuthCookiesIntoCookieHeader(cookieHeader, refreshResponse.headers),
  );
  const response = await createResponse(retryResponse);

  copyAuthCookies(refreshResponse.headers, response);

  return response;
}

async function proxyBackendRequest(request: NextRequest, context: BackendProxyContext) {
  const { path } = await context.params;
  const backendPath = `/${path.join("/")}`;
  const timeout = request.method === "GET" && DASHBOARD_READ_PATHS.has(backendPath)
    ? AbortSignal.timeout(DASHBOARD_UPSTREAM_TIMEOUT_MS)
    : undefined;
  const signal = timeout ? AbortSignal.any([request.signal, timeout]) : undefined;

  try {
    return await forwardBackendRequest(request, backendPath, signal);
  } catch (error) {
    if (signal?.aborted) {
      if (request.signal.aborted) return new NextResponse(null, { status: 499 });
      const locale = getLocaleFromCookieHeader(request.headers.get("cookie"));
      return NextResponse.json(
        {
          code: "DASHBOARD_DATA_TIMEOUT",
          detail: pickLocaleText(
            "Dữ liệu thống kê phản hồi quá chậm. Vui lòng thử lại.",
            "The dashboard data took too long to load. Please try again.",
            locale,
          ),
        },
        { status: 504, headers: { "Cache-Control": "private, no-store" } },
      );
    }
    if (!(error instanceof TypeError) || !error.cause) throw error;
    const cause = error.cause as { code?: string; errors?: Array<{ code?: string }> };
    console.warn("Backend connection failed", {
      method: request.method,
      path: request.nextUrl.pathname,
      codes: cause.errors?.map((item) => item.code) ?? [cause.code],
    });
    const locale = getLocaleFromCookieHeader(request.headers.get("cookie"));
    return NextResponse.json(
      {
        code: "BACKEND_UNAVAILABLE",
        detail: pickLocaleText(
          "Chưa thể kết nối đến dịch vụ. Vui lòng thử lại sau ít phút.",
          "Unable to connect to the service. Please try again in a few minutes.",
          locale,
        ),
      },
      { status: 503, headers: { "Cache-Control": "private, no-store", "Retry-After": "5" } },
    );
  }
}

export function GET(request: NextRequest, context: BackendProxyContext) {
  return proxyBackendRequest(request, context);
}

export function POST(request: NextRequest, context: BackendProxyContext) {
  return proxyBackendRequest(request, context);
}

export function PUT(request: NextRequest, context: BackendProxyContext) {
  return proxyBackendRequest(request, context);
}

export function PATCH(request: NextRequest, context: BackendProxyContext) {
  return proxyBackendRequest(request, context);
}

export function DELETE(request: NextRequest, context: BackendProxyContext) {
  return proxyBackendRequest(request, context);
}
