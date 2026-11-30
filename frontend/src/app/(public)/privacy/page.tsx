import type { Metadata } from "next";
import { getPolicyMetadata, PolicyPageView } from "@/components/legal";

export async function generateMetadata(): Promise<Metadata> {
  return getPolicyMetadata("privacy");
}

export default function PrivacyPage() {
  return <PolicyPageView slug="privacy" />;
}
