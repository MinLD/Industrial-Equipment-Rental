import type { Metadata } from "next";
import { getPolicyMetadata, PolicyPageView } from "@/components/legal";

export async function generateMetadata(): Promise<Metadata> {
  return getPolicyMetadata("rental-policy");
}

export default function RentalPolicyPage() {
  return <PolicyPageView slug="rental-policy" />;
}
