import type { Metadata } from "next";
import { getPolicyMetadata, PolicyPageView } from "@/components/legal";

export async function generateMetadata(): Promise<Metadata> {
  return getPolicyMetadata("complaint-policy");
}

export default function ComplaintPolicyPage() {
  return <PolicyPageView slug="complaint-policy" />;
}
