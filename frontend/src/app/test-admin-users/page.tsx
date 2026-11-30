import { notFound } from "next/navigation";
import { TestAdminUsersHarnessClient } from "./test-admin-users-harness-client";

export const dynamic = "force-dynamic";

export default function TestAdminUsersPage() {
  if (process.env.E2E_TEST_HARNESS !== "true") notFound();
  return <TestAdminUsersHarnessClient />;
}
