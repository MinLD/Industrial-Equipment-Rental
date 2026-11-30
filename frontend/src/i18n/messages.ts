import type { AppLocale } from "./locales";

export async function getMessagesForLocale(locale: AppLocale) {
  if (locale === "en") {
    const [
      common,
      navigation,
      auth,
      home,
      products,
      cart,
      checkout,
      orders,
      reviews,
      account,
      notifications,
      legal,
      own,
      admin,
      validations,
    ] = await Promise.all([
      import("@/messages/en/common.json"),
      import("@/messages/en/navigation.json"),
      import("@/messages/en/auth.json"),
      import("@/messages/en/home.json"),
      import("@/messages/en/products.json"),
      import("@/messages/en/cart.json"),
      import("@/messages/en/checkout.json"),
      import("@/messages/en/orders.json"),
      import("@/messages/en/reviews.json"),
      import("@/messages/en/account.json"),
      import("@/messages/en/notifications.json"),
      import("@/messages/en/legal.json"),
      import("@/messages/en/own.json"),
      import("@/messages/en/admin.json"),
      import("@/messages/en/validations.json"),
    ]);

    return {
      common: common.default,
      navigation: navigation.default,
      auth: auth.default,
      home: home.default,
      products: products.default,
      cart: cart.default,
      checkout: checkout.default,
      orders: orders.default,
      reviews: reviews.default,
      account: account.default,
      notifications: notifications.default,
      legal: legal.default,
      own: own.default,
      admin: admin.default,
      validations: validations.default,
    };
  }

  const [
    common,
    navigation,
    auth,
    home,
    products,
    cart,
    checkout,
    orders,
    reviews,
    account,
    notifications,
    legal,
    own,
    admin,
    validations,
  ] = await Promise.all([
    import("@/messages/vi/common.json"),
    import("@/messages/vi/navigation.json"),
    import("@/messages/vi/auth.json"),
    import("@/messages/vi/home.json"),
    import("@/messages/vi/products.json"),
    import("@/messages/vi/cart.json"),
    import("@/messages/vi/checkout.json"),
    import("@/messages/vi/orders.json"),
    import("@/messages/vi/reviews.json"),
    import("@/messages/vi/account.json"),
    import("@/messages/vi/notifications.json"),
    import("@/messages/vi/legal.json"),
    import("@/messages/vi/own.json"),
    import("@/messages/vi/admin.json"),
    import("@/messages/vi/validations.json"),
  ]);

  return {
    common: common.default,
    navigation: navigation.default,
    auth: auth.default,
    home: home.default,
    products: products.default,
    cart: cart.default,
    checkout: checkout.default,
    orders: orders.default,
    reviews: reviews.default,
    account: account.default,
    notifications: notifications.default,
    legal: legal.default,
    own: own.default,
    admin: admin.default,
    validations: validations.default,
  };
}

export type AppMessages = Awaited<ReturnType<typeof getMessagesForLocale>>;

export type MessageNamespace = keyof AppMessages;

export const BASE_CLIENT_NAMESPACES = ["common", "navigation"] as const satisfies readonly MessageNamespace[];

export const AUTH_CLIENT_NAMESPACES = [
  "common",
  "navigation",
  "auth",
] as const satisfies readonly MessageNamespace[];

export const PUBLIC_CLIENT_NAMESPACES = [
  "common",
  "navigation",
  "auth",
  "home",
  "products",
  "cart",
  "checkout",
  "orders",
  "reviews",
  "account",
  "notifications",
] as const satisfies readonly MessageNamespace[];

export const OWN_CLIENT_NAMESPACES = [
  "common",
  "navigation",
  "notifications",
  "own",
  "products",
  "orders",
  "reviews",
  "account",
] as const satisfies readonly MessageNamespace[];

export const ADMIN_CLIENT_NAMESPACES = [
  "common",
  "navigation",
  "notifications",
  "admin",
  "products",
  "orders",
] as const satisfies readonly MessageNamespace[];

export const ALL_CLIENT_NAMESPACES = [
  "common",
  "navigation",
  "auth",
  "home",
  "products",
  "cart",
  "checkout",
  "orders",
  "reviews",
  "account",
  "notifications",
  "own",
  "admin",
] as const satisfies readonly MessageNamespace[];

export function pickMessages(
  messages: Record<string, unknown>,
  namespaces: readonly MessageNamespace[],
): Record<string, unknown> {
  const picked: Record<string, unknown> = {};
  for (const ns of namespaces) {
    if (Object.prototype.hasOwnProperty.call(messages, ns)) {
      picked[ns] = messages[ns];
    }
  }
  return picked;
}
