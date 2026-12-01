import { notFound } from "next/navigation";
import { ResponsiveHarness } from "./responsive-harness";

export const dynamic = "force-dynamic";

export default async function ResponsiveTestPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  if (process.env.E2E_TEST_HARNESS !== "true") notFound();
  const { view } = await searchParams;
  return <ResponsiveHarness view={view} />;
}
