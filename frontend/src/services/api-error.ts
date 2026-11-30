import { pickLocaleText } from "../i18n/pure.ts";

export type BackendProblemDetails = {
  detail?: string | null;
  errors?: unknown;
  instance?: string | null;
  message?: string | null;
  status?: number | null;
  title?: string | null;
  type?: string | null;
  [key: string]: unknown;
};

export type ApiErrorDetails = BackendProblemDetails & {
  code?: string;
  fieldErrors: Record<string, string[]>;
  message: string;
  status: number;
};

export type ApiResult<T> =
  { success: true; data: T } | { success: false; error: ApiErrorDetails };

export function normalizeApiError(
  response: Pick<Response, "status">,
  responseBody: unknown,
  fallbackMessage?: string,
): ApiErrorDetails {
  const code =
    getStringProperty(responseBody, "title") ??
    getStringProperty(responseBody, "code");

  return {
    ...(responseBody &&
    typeof responseBody === "object" &&
    !Array.isArray(responseBody)
      ? responseBody
      : {}),
    ...(code ? { code } : {}),
    fieldErrors: getApiFieldErrors(responseBody),
    message:
      getApiErrorMessage(responseBody) ??
      fallbackMessage ??
      getHttpErrorMessage(response.status),
    // HTTP status is authoritative; the response body may omit it or contain 0.
    status: response.status,
  };
}

export class ApiError extends Error {
  readonly code: ApiErrorDetails["code"];
  readonly details: ApiErrorDetails;
  readonly fieldErrors: ApiErrorDetails["fieldErrors"];
  readonly responseBody: unknown;
  readonly status: number;
  readonly statusText: string;

  constructor(
    response: Response,
    responseBody?: unknown,
    fallbackMessage?: string,
  ) {
    const details = normalizeApiError(response, responseBody, fallbackMessage);
    super(details.message);
    this.name = "ApiError";
    this.code = details.code;
    this.details = details;
    this.fieldErrors = details.fieldErrors;
    this.responseBody = responseBody;
    this.status = details.status;
    this.statusText = response.statusText;
  }
}

export class ApiInputError extends Error {
  readonly fieldErrors: Record<string, string[]>;

  constructor(
    message: string,
    fieldErrors: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = "ApiInputError";
    this.fieldErrors = fieldErrors;
  }
}

export function getApiFieldErrors(
  responseBody: unknown,
): Record<string, string[]> {
  if (!responseBody || typeof responseBody !== "object") {
    return {};
  }

  const result: Record<string, string[]> = {};

  // 1. Process "errors"
  if ("errors" in responseBody && responseBody.errors && typeof responseBody.errors === "object") {
    const errors = responseBody.errors;
    if (Array.isArray(errors)) {
      for (const item of errors) {
        if (item && typeof item === "object") {
          const field = getStringProperty(item, "field") ?? getStringProperty(item, "propertyName") ?? "";
          const msg = getStringProperty(item, "message") ?? getStringProperty(item, "errorMessage") ?? getStringProperty(item, "code");
          if (field && msg) {
            (result[field] ??= []).push(msg);
          }
        }
      }
    } else {
      for (const [field, value] of Object.entries(errors)) {
        const messages = collectValidationMessages(value);
        if (messages.length > 0) {
          (result[field] ??= []).push(...messages);
        }
      }
    }
  }

  // 2. Process "fieldErrors"
  if ("fieldErrors" in responseBody && responseBody.fieldErrors && typeof responseBody.fieldErrors === "object") {
    const fieldErrors = responseBody.fieldErrors;
    if (Array.isArray(fieldErrors)) {
      for (const item of fieldErrors) {
        if (item && typeof item === "object") {
          const field = getStringProperty(item, "field") ?? getStringProperty(item, "propertyName") ?? "";
          const msg = getStringProperty(item, "message") ?? getStringProperty(item, "errorMessage") ?? getStringProperty(item, "code");
          if (field && msg) {
            (result[field] ??= []).push(msg);
          }
        }
      }
    } else {
      for (const [field, value] of Object.entries(fieldErrors)) {
        const messages = collectValidationMessages(value);
        if (messages.length > 0) {
          (result[field] ??= []).push(...messages);
        }
      }
    }
  }

  return result;
}

export async function readResponseJson(response: Response) {
  try {
    return (await response.clone().json()) as unknown;
  } catch {
    return undefined;
  }
}

export async function getResponseErrorMessage(
  response: Response,
  fallbackMessage: string,
) {
  const responseBody = await readResponseJson(response);

  return normalizeApiError(response, responseBody, fallbackMessage).message;
}

export function getApiErrorMessage(responseBody: unknown) {
  return (
    getStringProperty(responseBody, "detail") ??
    getValidationErrorMessage(responseBody) ??
    getStringProperty(responseBody, "title") ??
    getStringProperty(responseBody, "message") ??
    getStringProperty(responseBody, "error") ??
    getStringProperty(responseBody, "errorMessage")
  );
}

function getValidationErrorMessage(responseBody: unknown) {
  if (!responseBody || typeof responseBody !== "object") {
    return null;
  }

  const fieldErrors = getApiFieldErrors(responseBody);
  const allMessages = Object.values(fieldErrors).flat();
  if (allMessages.length > 0) {
    return allMessages.join("\n");
  }

  return null;
}

function collectValidationMessages(value: unknown): string[] {
  if (typeof value === "string") {
    return [value];
  }

  if (Array.isArray(value)) {
    return value.flatMap(collectValidationMessages);
  }

  if (value && typeof value === "object") {
    return Object.values(value).flatMap(collectValidationMessages);
  }

  return [];
}

function getHttpErrorMessage(status: number) {
  switch (status) {
    case 400:
    case 422:
      return pickLocaleText(
        "Dữ liệu gửi lên không hợp lệ.",
        "Submitted data is invalid.",
      );
    case 401:
      return pickLocaleText(
        "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
        "Your session is invalid or has expired.",
      );
    case 403:
      return pickLocaleText(
        "Bạn không có quyền thực hiện thao tác này.",
        "You do not have permission to perform this action.",
      );
    case 404:
      return pickLocaleText(
        "Không tìm thấy dữ liệu yêu cầu.",
        "The requested data was not found.",
      );
    case 409:
      return pickLocaleText(
        "Dữ liệu bị trùng hoặc trạng thái không phù hợp.",
        "Duplicate data or invalid state.",
      );
    case 429:
      return pickLocaleText(
        "Bạn gửi quá nhiều yêu cầu. Vui lòng thử lại sau.",
        "Too many requests. Please try again later.",
      );
    default:
      return pickLocaleText(
        "Không thể xử lý yêu cầu lúc này. Vui lòng thử lại.",
        "Unable to process the request right now. Please try again.",
      );
  }
}

function getStringProperty(responseBody: unknown, propertyName: string) {
  if (!responseBody || typeof responseBody !== "object") {
    return null;
  }

  const value = (responseBody as BackendProblemDetails)[propertyName];

  return typeof value === "string" && value.trim() ? value : null;
}
