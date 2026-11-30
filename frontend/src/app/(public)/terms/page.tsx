import type { Metadata } from "next";
import { getPolicyMetadata, PolicyPageView } from "@/components/legal";

export async function generateMetadata(): Promise<Metadata> {
  return getPolicyMetadata("terms");
}

export default function TermsPage() {
  return <PolicyPageView slug="terms" />;
}
