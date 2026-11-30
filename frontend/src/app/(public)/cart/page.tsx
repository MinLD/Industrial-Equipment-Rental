import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CartPage } from "@/components/cart/cart-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("cart.metadata");
  return { title: t("title") };
}

export default function Page() {
  return <CartPage />;
}
