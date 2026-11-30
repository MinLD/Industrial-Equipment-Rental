import { notFound } from "next/navigation";
import { TestWarehouseHarnessClient } from "./test-warehouse-harness-client";

export const dynamic = "force-dynamic";

export default function TestWarehouseHarnessPage() {
  if (process.env.E2E_TEST_HARNESS !== "true") {
    notFound();
  }

  return <TestWarehouseHarnessClient />;
}
