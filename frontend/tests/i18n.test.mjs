import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE_NAME,
  SUPPORTED_LOCALES,
  getAcceptLanguageHeader,
  getIntlLocale,
  normalizeLocale,
} from "../src/i18n/locales.ts";
import {
  getLocaleFromCookieHeader,
  interpolateText,
  pickLocaleText,
} from "../src/i18n/pure.ts";

const MESSAGES_ROOT = path.resolve("src/messages");

function flattenKeys(obj, prefix = "") {
  const result = new Map();
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      for (const [nestedKey, nestedVal] of flattenKeys(value, fullKey)) {
        result.set(nestedKey, nestedVal);
      }
    } else {
      result.set(fullKey, value);
    }
  }
  return result;
}

function extractPlaceholders(value) {
  if (typeof value !== "string") {
    return [];
  }
  const matches = value.matchAll(/\{([a-zA-Z0-9_]+)(?:,[^}]*)?\}/g);
  return [...new Set([...matches].map((m) => m[1]))].sort();
}

test("normalizeLocale resolves supported locales and falls back to vi", () => {
  assert.equal(DEFAULT_LOCALE, "vi");
  assert.deepEqual(SUPPORTED_LOCALES, ["vi", "en"]);
  assert.equal(normalizeLocale("vi"), "vi");
  assert.equal(normalizeLocale("en"), "en");
  assert.equal(normalizeLocale("en-US"), "en");
  assert.equal(normalizeLocale("vi_VN"), "vi");
  assert.equal(normalizeLocale("fr"), "vi");
  assert.equal(normalizeLocale(""), "vi");
  assert.equal(normalizeLocale(null), "vi");
});

test("getIntlLocale and getAcceptLanguageHeader return expected values", () => {
  assert.equal(getIntlLocale("vi"), "vi-VN");
  assert.equal(getIntlLocale("en"), "en-US");
  assert.match(getAcceptLanguageHeader("vi"), /^vi-VN/);
  assert.match(getAcceptLanguageHeader("en"), /^en-US/);
});

test("getLocaleFromCookieHeader extracts indurental_locale safely", () => {
  assert.equal(getLocaleFromCookieHeader(null), "vi");
  assert.equal(getLocaleFromCookieHeader("foo=bar"), "vi");
  assert.equal(
    getLocaleFromCookieHeader(`foo=1; ${LOCALE_COOKIE_NAME}=en; bar=2`),
    "en",
  );
  assert.equal(
    getLocaleFromCookieHeader(`${LOCALE_COOKIE_NAME}=vi`),
    "vi",
  );
  assert.equal(
    getLocaleFromCookieHeader(`${LOCALE_COOKIE_NAME}=invalid`),
    "vi",
  );
});

test("pickLocaleText and interpolateText work purely in Node", () => {
  assert.equal(pickLocaleText("Xin chào", "Hello", "vi"), "Xin chào");
  assert.equal(pickLocaleText("Xin chào", "Hello", "en"), "Hello");
  assert.equal(pickLocaleText("Mặc định", "Default"), "Mặc định");
  assert.equal(
    interpolateText("Tối đa {count} ảnh", { count: 10 }),
    "Tối đa 10 ảnh",
  );
});

test("vi and en message namespaces have 100% key and ICU placeholder parity", () => {
  const viFiles = fs
    .readdirSync(path.join(MESSAGES_ROOT, "vi"))
    .filter((f) => f.endsWith(".json"))
    .sort();
  const enFiles = fs
    .readdirSync(path.join(MESSAGES_ROOT, "en"))
    .filter((f) => f.endsWith(".json"))
    .sort();

  assert.deepEqual(viFiles, enFiles, "vi and en must have identical namespace files");
  assert.ok(viFiles.length >= 15, "expected at least 15 namespace files");

  for (const file of viFiles) {
    const viData = JSON.parse(
      fs.readFileSync(path.join(MESSAGES_ROOT, "vi", file), "utf8"),
    );
    const enData = JSON.parse(
      fs.readFileSync(path.join(MESSAGES_ROOT, "en", file), "utf8"),
    );

    const viFlat = flattenKeys(viData);
    const enFlat = flattenKeys(enData);

    const missingInEn = [...viFlat.keys()].filter((k) => !enFlat.has(k));
    const extraInEn = [...enFlat.keys()].filter((k) => !viFlat.has(k));

    assert.deepEqual(
      missingInEn,
      [],
      `${file}: keys missing in en: ${missingInEn.slice(0, 10).join(", ")}`,
    );
    assert.deepEqual(
      extraInEn,
      [],
      `${file}: extra keys in en: ${extraInEn.slice(0, 10).join(", ")}`,
    );

    for (const [key, viVal] of viFlat.entries()) {
      const enVal = enFlat.get(key);
      if (typeof viVal === "string") {
        assert.equal(
          typeof enVal,
          "string",
          `${file}:${key} type mismatch between vi and en`,
        );
        assert.ok(viVal.trim().length > 0, `${file}:${key} is empty in vi`);
        assert.ok(enVal.trim().length > 0, `${file}:${key} is empty in en`);

        const viVars = extractPlaceholders(viVal);
        const enVars = extractPlaceholders(enVal);
        assert.deepEqual(
          enVars,
          viVars,
          `${file}:${key} ICU placeholders mismatch: vi=${JSON.stringify(viVars)} en=${JSON.stringify(enVars)}`,
        );
      }
    }
  }
});
