// Unit tests for the admin-members Edge Function (FR-11 resend invite).
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadEdgeFunction, fakeSupabase, jsonRequest } from "../lib/source.mjs";

const env = { SITE_URL: "https://ceoxb.pages.dev", SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k" };
const target = "11111111-2222-4333-8444-555555555555";
const longAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

function setup({ callerRole = "admin", targetRole = "member", member, setUp = false } = {}) {
  const db = fakeSupabase({
    user: { id: "admin-1" },
    tables: { user_roles: [{ data: callerRole ? { role: callerRole } : null }, { data: targetRole ? { role: targetRole } : null }] },
    rpc: { ceoxb_member_is_set_up: { data: setUp, error: null } },
    auth: {
      getUserById: { data: { user: member === undefined
        ? { email: "m@example.com", invited_at: longAgo, email_confirmed_at: null }
        : member }, error: null },
    },
  });
  const handler = loadEdgeFunction("admin-members", { env, createClient: () => db });
  return { handler, db };
}

async function send(handler, body) {
  const response = await handler(jsonRequest(body, { token: "jwt" }));
  return { status: response.status, body: await response.json() };
}

test("UT-31 [FR-11][NFR-Security] only admins can resend invites", async () => {
  const { handler } = setup({ callerRole: "member" });
  assert.equal((await send(handler, { action: "resend_invite", userId: target })).status, 403);
});

test("UT-32 [FR-11] the request must name a real action and a valid user id", async () => {
  assert.equal((await send(setup().handler, { action: "delete_user", userId: target })).status, 400);
  assert.equal((await send(setup().handler, { action: "resend_invite", userId: "1 or 1=1" })).status, 400);
});

test("UT-33 [FR-11] people without a role can't be re-invited", async () => {
  const { handler } = setup({ targetRole: null });
  assert.equal((await send(handler, { action: "resend_invite", userId: target })).status, 404);
});

test("UT-34 [FR-11] members who already set up their account aren't emailed", async () => {
  const { handler } = setup({ setUp: true });
  assert.equal((await send(handler, { action: "resend_invite", userId: target })).status, 409);
});

test("UT-35 [FR-11][NFR-Security] only one resend per member every 10 minutes", async () => {
  const { handler, db } = setup({ member: { email: "m@example.com", invited_at: new Date().toISOString() } });
  assert.equal((await send(handler, { action: "resend_invite", userId: target })).status, 429);
  assert.equal(db.calls.some((c) => c.auth), false);
});

test("UT-36 [FR-11] an unaccepted invite is sent again as an invite", async () => {
  const { handler, db } = setup();
  assert.equal((await send(handler, { action: "resend_invite", userId: target })).status, 200);
  const call = db.calls.find((c) => c.auth === "inviteUserByEmail");
  assert.equal(call.args[1].redirectTo, "https://ceoxb.pages.dev/onboarding_files/set-password.html");
});

test("UT-37 [FR-11] an accepted invite without a password gets a set-password email instead", async () => {
  const { handler, db } = setup({ member: { email: "m@example.com", invited_at: longAgo, email_confirmed_at: longAgo } });
  assert.equal((await send(handler, { action: "resend_invite", userId: target })).status, 200);
  assert.ok(db.calls.find((c) => c.auth === "resetPasswordForEmail"));
});
