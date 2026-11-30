import { notFound } from "next/navigation";
import { TestReviewsHarnessClient } from "./test-reviews-harness-client";

export const dynamic = "force-dynamic";

export default function TestReviewsHarnessPage() {
  if (process.env.E2E_TEST_HARNESS !== "true") {
    notFound();
  }

  return <TestReviewsHarnessClient />;
}
