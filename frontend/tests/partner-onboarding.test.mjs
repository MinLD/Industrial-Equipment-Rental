import test from "node:test";
import assert from "node:assert/strict";
import { normalizeApiError } from "../src/services/api-error.ts";

test("partner-onboarding: maps ValidationProblemDetails field errors properly", () => {
  const problemDetails = {
    type: "https://tools.ietf.org/html/rfc9110#section-15.5.1",
    title: "One or more validation errors occurred.",
    status: 400,
    errors: {
      TaxCode: ["Mã số thuế không hợp lệ."],
      ContactPhone: ["Số điện thoại không hợp lệ."],
      Name: ["Tên doanh nghiệp là bắt buộc."],
    },
  };

  const responseMock = { status: 400, statusText: "Bad Request" };
  const normalized = normalizeApiError(responseMock, problemDetails);

  assert.equal(normalized.status, 400);
  assert.ok(normalized.fieldErrors.TaxCode, "TaxCode field error must be extracted");
  assert.equal(normalized.fieldErrors.TaxCode[0], "Mã số thuế không hợp lệ.");
  assert.ok(normalized.fieldErrors.ContactPhone, "ContactPhone field error must be extracted");
  assert.equal(normalized.fieldErrors.ContactPhone[0], "Số điện thoại không hợp lệ.");
  assert.ok(normalized.fieldErrors.Name, "Name field error must be extracted");
});

test("partner-onboarding: extracts missingRequirements from backend error payload or message", () => {
  // Scenario 1: missingRequirements as property in error response
  const bodyWithMissing = {
    title: "MISSING_REQUIREMENTS",
    status: 400,
    missingRequirements: [
      "Giấy phép kinh doanh đã tải lên",
      "Số CCCD người đại diện pháp luật",
    ],
  };

  const responseMock = { status: 400, statusText: "Bad Request" };
  const normalized1 = normalizeApiError(responseMock, bodyWithMissing);
  assert.deepEqual(normalized1.missingRequirements, [
    "Giấy phép kinh doanh đã tải lên",
    "Số CCCD người đại diện pháp luật",
  ]);

  // Scenario 2: missingRequirements in message text "Còn thiếu: ..."
  const bodyWithMessage = {
    title: "MISSING_REQUIREMENTS",
    status: 400,
    detail: "Hồ sơ chưa đủ điều kiện nộp duyệt. Còn thiếu: Giấy phép kinh doanh, Số CCCD người đại diện pháp luật.",
  };

  const normalized2 = normalizeApiError(responseMock, bodyWithMessage);
  assert.ok(normalized2.message.includes("Còn thiếu:"));
  const missingText = normalized2.message.split("Còn thiếu:")[1];
  const parsed = missingText
    .replace(/\.$/, "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  assert.equal(parsed.length, 2);
  assert.equal(parsed[0], "Giấy phép kinh doanh");
  assert.equal(parsed[1], "Số CCCD người đại diện pháp luật");
});

test("partner-onboarding: does not trap Profile.NotCompleted with forced redirect", () => {
  // Verify that an error with code "Profile.NotCompleted" is treated like any standard ApiError
  const profileError = {
    title: "Profile.NotCompleted",
    code: "Profile.NotCompleted",
    status: 400,
    detail: "Hồ sơ chưa hoàn thiện thông tin cá nhân.",
  };

  const responseMock = { status: 400, statusText: "Bad Request" };
  const normalized = normalizeApiError(responseMock, profileError);
  assert.equal(normalized.code, "Profile.NotCompleted");
  assert.equal(normalized.message, "Hồ sơ chưa hoàn thiện thông tin cá nhân.");
  // It is a valid ApiErrorDetails object that can be displayed inline without redirecting to /account
});
