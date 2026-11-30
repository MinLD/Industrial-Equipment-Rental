import test from "node:test";
import assert from "node:assert/strict";

const { buyNowCheckoutSchema } = await import(
  "../src/lib/validations/checkout.ts"
);

test("buyNowCheckoutSchema validates valid checkout inputs with bankAccountId", () => {
  const result = buyNowCheckoutSchema.safeParse({
    addressId: "addr-123",
    deliveryNote: "Gọi trước khi giao hàng",
    bankAccountId: "bank-acc-456",
    termsAccepted: true,
  });
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.addressId, "addr-123");
    assert.equal(result.data.bankAccountId, "bank-acc-456");
    assert.equal(result.data.termsAccepted, true);
  }
});

test("buyNowCheckoutSchema rejects missing or empty bankAccountId", () => {
  const empty = buyNowCheckoutSchema.safeParse({
    addressId: "addr-123",
    deliveryNote: "",
    bankAccountId: "",
    termsAccepted: true,
  });
  assert.equal(empty.success, false);

  const missing = buyNowCheckoutSchema.safeParse({
    addressId: "addr-123",
    deliveryNote: "",
    termsAccepted: true,
  });
  assert.equal(missing.success, false);
});

test("buyNowCheckoutSchema rejects missing addressId or unaccepted terms", () => {
  const missingAddress = buyNowCheckoutSchema.safeParse({
    addressId: "",
    deliveryNote: "",
    bankAccountId: "bank-acc-456",
    termsAccepted: true,
  });
  assert.equal(missingAddress.success, false);

  const termsNotAccepted = buyNowCheckoutSchema.safeParse({
    addressId: "addr-123",
    deliveryNote: "",
    bankAccountId: "bank-acc-456",
    termsAccepted: false,
  });
  assert.equal(termsNotAccepted.success, false);
});

test("buyNowCheckoutSchema accepts Pickup deliveryMethod without addressId when recipient is provided", () => {
  const result = buyNowCheckoutSchema.safeParse({
    deliveryMethod: "Pickup",
    recipientName: "Nguyen Van A",
    recipientPhone: "0912345678",
    bankAccountId: "bank-acc-456",
    termsAccepted: true,
  });
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.deliveryMethod, "Pickup");
    assert.equal(result.data.recipientName, "Nguyen Van A");
    assert.equal(result.data.recipientPhone, "0912345678");
  }
});

test("buyNowCheckoutSchema rejects Pickup deliveryMethod when recipientName or recipientPhone is missing/invalid", () => {
  const missingName = buyNowCheckoutSchema.safeParse({
    deliveryMethod: "Pickup",
    recipientName: "",
    recipientPhone: "0912345678",
    bankAccountId: "bank-acc-456",
    termsAccepted: true,
  });
  assert.equal(missingName.success, false);

  const invalidPhone = buyNowCheckoutSchema.safeParse({
    deliveryMethod: "Pickup",
    recipientName: "Nguyen Van A",
    recipientPhone: "12345",
    bankAccountId: "bank-acc-456",
    termsAccepted: true,
  });
  assert.equal(invalidPhone.success, false);
});

test("buyNowCheckoutSchema defaults saveContactToAccount to false", () => {
  const result = buyNowCheckoutSchema.safeParse({
    addressId: "addr-123",
    deliveryNote: "",
    bankAccountId: "bank-acc-456",
    termsAccepted: true,
  });
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.saveContactToAccount, false);
  }
});

test("buyNowCheckoutSchema preserves saveContactToAccount when true", () => {
  const result = buyNowCheckoutSchema.safeParse({
    deliveryMethod: "Pickup",
    recipientName: "Nguyen Van A",
    recipientPhone: "0912345678",
    bankAccountId: "bank-acc-456",
    termsAccepted: true,
    saveContactToAccount: true,
  });
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.saveContactToAccount, true);
    assert.equal(result.data.recipientName, "Nguyen Van A");
    assert.equal(result.data.recipientPhone, "0912345678");
  }
});

test("buyNowCheckoutSchema accepts valid Vietnamese phone formats (+84 and 0)", () => {
  const with0 = buyNowCheckoutSchema.safeParse({
    deliveryMethod: "Pickup",
    recipientName: "Nguyen Van A",
    recipientPhone: "0987654321",
    bankAccountId: "bank-acc-456",
    termsAccepted: true,
  });
  assert.equal(with0.success, true);

  const with84 = buyNowCheckoutSchema.safeParse({
    deliveryMethod: "Pickup",
    recipientName: "Nguyen Van A",
    recipientPhone: "+84987654321",
    bankAccountId: "bank-acc-456",
    termsAccepted: true,
  });
  assert.equal(with84.success, true);
});

test("buyNowCheckoutSchema does not require profile completion (no citizenId or dateOfBirth)", () => {
  const result = buyNowCheckoutSchema.safeParse({
    deliveryMethod: "Pickup",
    recipientName: "User Without CCCD",
    recipientPhone: "0912345678",
    bankAccountId: "bank-acc-456",
    termsAccepted: true,
  });
  assert.equal(result.success, true);
  assert.equal("citizenId" in result.data, false);
  assert.equal("dateOfBirth" in result.data, false);
  assert.equal("isProfileCompleted" in result.data, false);
});
