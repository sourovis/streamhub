import test from "node:test";
import assert from "node:assert/strict";
import { rolePermissions } from "../src/lib/admin/permissions.ts";
import { canGrantPermissions, transitionContentStatus } from "../src/lib/admin/policy.ts";

test("the four starter roles follow the least-privilege defaults", () => {
  assert.deepEqual(new Set(Object.keys(rolePermissions)), new Set(["super_admin", "admin", "moderator", "editor"]));
  assert.ok(rolePermissions.super_admin.includes("security.manage"));
  assert.ok(!rolePermissions.admin.includes("staff.manage"));
  assert.ok(!rolePermissions.moderator.includes("content.publish"));
  assert.ok(rolePermissions.moderator.includes("reports.resolve"));
  assert.ok(rolePermissions.editor.includes("catalog.submit"));
  assert.ok(!rolePermissions.editor.includes("content.approve"));
  assert.ok(!rolePermissions.editor.includes("content.publish"));
});

test("role managers cannot grant permissions they do not have", () => {
  const admin = rolePermissions.admin;
  assert.equal(canGrantPermissions(admin, ["catalog.view", "content.approve"]), true);
  assert.equal(canGrantPermissions(admin, ["catalog.view", "security.manage"]), false);
  assert.equal(canGrantPermissions(rolePermissions.moderator, ["staff.manage"]), false);
});

test("content cannot enter review until rights are verified", () => {
  assert.throws(
    () => transitionContentStatus("submit", "draft", false, ""),
    (error) => error.status === 400,
  );
  assert.deepEqual(transitionContentStatus("submit", "draft", true, ""), {
    status: "pending_review",
    rejectionReason: "",
  });
});

test("only pending records can be approved or rejected, and rejections need a reason", () => {
  assert.throws(() => transitionContentStatus("approve", "draft", true, ""), (error) => error.status === 409);
  assert.throws(() => transitionContentStatus("reject", "pending_review", true, ""), (error) => error.status === 400);
  assert.deepEqual(transitionContentStatus("reject", "pending_review", true, "Missing rights details"), {
    status: "rejected",
    rejectionReason: "Missing rights details",
  });
});

test("publishing requires approval and verified rights; published records must be unpublished before archive", () => {
  assert.throws(() => transitionContentStatus("publish", "pending_review", true, ""), (error) => error.status === 409);
  assert.throws(() => transitionContentStatus("publish", "approved", false, ""), (error) => error.status === 400);
  assert.equal(transitionContentStatus("publish", "approved", true, "").status, "published");
  assert.throws(() => transitionContentStatus("archive", "published", true, ""), (error) => error.status === 409);
  assert.equal(transitionContentStatus("unpublish", "published", true, "").status, "approved");
});
