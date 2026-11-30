import type { Metadata } from "next";
import { getPolicyMetadata, PolicyPageView } from "@/components/legal";

export async function generateMetadata(): Promise<Metadata> {
  return getPolicyMetadata("rental-guide");
}

export default function RentalGuidePage() {
  return <PolicyPageView slug="rental-guide" />;
}
