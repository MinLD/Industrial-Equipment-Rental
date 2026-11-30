import test from "node:test";
import assert from "node:assert/strict";
import {
  createAdminUserSchema,
  createAdminUserRequestSchema,
} from "../src/lib/validations/admin-users.ts";

const details = { email: "admin-test@example.com", fullName: "Quản trị thử nghiệm", password: "Test-password-123!" };
const roleId = "0194eb8f-1111-7000-8000-000000000001";

test("create user form requires the actual role ID, not its display name", () => {
  for (const value of [undefined, "", "admin", "invalid-id"]) {
    const parsed = createAdminUserSchema.safeParse({ ...details, roleId: value });
    assert.equal(parsed.success, false);
    assert.equal(parsed.error.issues[0].path[0], "roleId");
  }
  assert.equal(createAdminUserSchema.safeParse({ ...details, roleId }).success, true);
});

test("create user request requires a nonempty array of valid role IDs", () => {
  for (const roleIds of [undefined, null, [], ["admin"], [""]]) {
    const parsed = createAdminUserRequestSchema.safeParse({ ...details, roleIds });
    assert.equal(parsed.success, false);
    assert.equal(parsed.error.issues[0].path[0], "roleIds");
  }
  assert.deepEqual(createAdminUserRequestSchema.parse({ ...details, roleIds: [roleId] }).roleIds, [roleId]);
});
