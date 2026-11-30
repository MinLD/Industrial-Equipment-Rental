import type { Metadata } from "next";
import { getPolicyMetadata, PolicyPageView } from "@/components/legal";

export async function generateMetadata(): Promise<Metadata> {
  return getPolicyMetadata("cancellation-policy");
}

export default function CancellationPolicyPage() {
  return <PolicyPageView slug="cancellation-policy" />;
}
