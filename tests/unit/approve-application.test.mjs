// Unit tests for the approve-application Edge Function (FR-2): only admins
// can review, each application is reviewed once, and failures roll back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadEdgeFunction, fakeSupabase, jsonRequest } from "../lib/source.mjs";

const env = { SITE_URL: "https://ceoxb.pages.dev/", SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k" };
const adminUser = { id: "admin-1" };
const application = { id: 7, first_name: "Ada", last_name: "Lovelace", email: " Ada@Example.com " };

function setup({ user = adminUser, role = "admin", claim = application, invite, roleError = null, envOverride } = {}) {
  const db = fakeSupabase({
    user,
    tables: {
      user_roles: [{ data: role ? { role } : null }, { error: roleError }],
      applications: [{ data: claim, error: null }, { error: null }, { error: null }],
    },
    auth: invite ? { invite } : {},
  });
  const handler = loadEdgeFunction("approve-application", { env: envOverride || env, createClient: () => db });
  return { handler, db };
}

async function send(handler, body) {
  const response = await handler(jsonRequest(body, { token: "jwt" }));
  return { status: response.status, body: await response.json() };
}

test("UT-23 [FR-2] signed-out callers are refused", async () => {
  const { handler } = setup({ user: null });
  assert.equal((await send(handler, { applicationId: 7, decision: "approve" })).status, 401);
});

test("UT-24 [FR-2][NFR-Security] members who aren't admins are refused", async () => {
  const { handler, db } = setup({ role: "member" });
  const result = await send(handler, { applicationId: 7, decision: "approve" });
  assert.equal(result.status, 403);
  assert.equal(db.calls.some((c) => c.table === "applications"), false);
});

test("UT-25 [FR-2] bad input is rejected", async () => {
  assert.equal((await send(setup().handler, { applicationId: "7", decision: "approve" })).status, 400);
  assert.equal((await send(setup().handler, { applicationId: 7, decision: "delete" })).status, 400);
});

test("UT-26 [FR-2] an application that was already reviewed can't be reviewed again", async () => {
  const { handler } = setup({ claim: null });
  const result = await send(handler, { applicationId: 7, decision: "approve" });
  assert.equal(result.status, 409);
});

test("UT-27 [FR-2] approving invites the applicant to the set-password page and grants member", async () => {
  const { handler, db } = setup();
  const result = await send(handler, { applicationId: 7, decision: "approve" });
  assert.equal(result.status, 200);
  assert.equal(result.body.invited, true);

  const invite = db.calls.find((c) => c.auth === "inviteUserByEmail");
  assert.equal(invite.args[0], "ada@example.com", "email is trimmed and lower-cased");
  assert.equal(invite.args[1].redirectTo, "https://ceoxb.pages.dev/onboarding_files/set-password.html",
    "link uses the server's SITE_URL, never the browser's address");

  const roleWrite = db.calls.filter((c) => c.table === "user_roles")[1].ops.find((o) => o[0] === "upsert");
  assert.deepEqual({ ...roleWrite[1] }, { user_id: "new-user-id", role: "member" });
  assert.equal(roleWrite[2].ignoreDuplicates, true, "an existing role (e.g. admin) is never downgraded");
});

test("UT-28 [FR-2] declining sends no email", async () => {
  const { handler, db } = setup();
  const result = await send(handler, { applicationId: 7, decision: "decline" });
  assert.equal(result.status, 200);
  assert.equal(db.calls.some((c) => c.auth === "inviteUserByEmail"), false);
});

test("UT-29 [FR-2][NFR-Errors] if the invite email fails, the application goes back to pending", async () => {
  const { handler, db } = setup({ invite: { data: null, error: { status: 500, message: "SMTP down" } } });
  const result = await send(handler, { applicationId: 7, decision: "approve" });
  assert.equal(result.status, 500);
  assert.match(result.body.error, /still pending/);
  const revert = db.calls.filter((c) => c.table === "applications").at(-1).ops.find((o) => o[0] === "update");
  assert.equal(revert[1].status, "pending");
});

test("UT-30 [FR-2] approvals are refused until SITE_URL is configured", async () => {
  const { handler } = setup({ envOverride: { SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k" } });
  assert.equal((await send(handler, { applicationId: 7, decision: "approve" })).status, 500);
});
