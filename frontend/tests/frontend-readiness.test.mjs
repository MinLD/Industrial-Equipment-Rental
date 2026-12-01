import assert from "node:assert/strict";
import test from "node:test";
import { GET } from "../src/app/api/health/ready/route.ts";

test("frontend readiness returns a successful response without rendering a page", async () => {
  const response = GET();
  assert.equal(response.status, 204);
  assert.equal(await response.text(), "");
});
