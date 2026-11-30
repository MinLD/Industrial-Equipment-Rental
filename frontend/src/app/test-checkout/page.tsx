import { notFound } from "next/navigation";
import { TestCheckoutHarnessClient } from "./test-checkout-harness-client";

export const dynamic = "force-dynamic";

export default function TestCheckoutHarnessPage() {
  if (process.env.E2E_TEST_HARNESS !== "true") {
    notFound();
  }

  return <TestCheckoutHarnessClient />;
}
