import type { Metadata } from "next";
import { getPolicyMetadata, PolicyPageView } from "@/components/legal";

export async function generateMetadata(): Promise<Metadata> {
  return getPolicyMetadata("payment-policy");
}

export default function PaymentPolicyPage() {
  return <PolicyPageView slug="payment-policy" />;
}
