import { notFound } from "next/navigation";
import { TestHandoverHarnessClient } from "./test-handover-harness-client";
import { EvidenceHarnessClient } from "./evidence-harness-client";

export const dynamic = "force-dynamic";

export default async function TestHandoverHarnessPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  if (process.env.E2E_TEST_HARNESS !== "true") {
    notFound();
  }

  const { view } = await searchParams;
  if (view === "return-history") return <EvidenceHarnessClient history />;
  return view === "evidence" ? <EvidenceHarnessClient /> : <TestHandoverHarnessClient />;
}
