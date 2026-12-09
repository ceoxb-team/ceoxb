// Security and privacy tests through the real public API (the same one the
// website uses), with temporary accounts for each role.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { anonClient, serviceClient, createTestUser, cleanupTestData } from "../lib/supa.mjs";
import { SUPABASE_URL, ANON_KEY, SERVICE_KEY, RUN_ID } from "../lib/env.mjs";

const PRODUCTION_URL = process.env.PRODUCTION_URL || "https://ceoxb.pages.dev";
const users = {};
let conversationId;

before(async () => {
  if (!SERVICE_KEY) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set in tests/.env");
  users.a = await createTestUser("sec-a", "member", "E2E Security A");
  users.b = await createTestUser("sec-b", "member", "E2E Security B");
  users.c = await createTestUser("sec-c", "member", "E2E Security C");
  users.admin = await createTestUser("sec-admin", "admin", "E2E Security Admin");
  users.expert = await createTestUser("sec-expert", "expert", "E2E Security Expert");
  users.pending = await createTestUser("sec-pending", null, "E2E Security Pending");

  const { data } = await users.a.client.rpc("ceoxb_start_conversation", { other: users.b.id });
  conversationId = data;
  await users.a.client.from("ceoxb_direct_messages")
    .insert({ conversation_id: conversationId, body: "private hello" });
});

after(async () => {
  await serviceClient().storage.from("avatars").remove([`${users.a?.id}/avatar.png`]);
  await cleanupTestData();
  // Close live connections so the test process can exit
  for (const user of Object.values(users)) {
    await user.client.removeAllChannels();
    user.client.realtime.disconnect();
  }
});

async function callFunction(name, body, accessToken) {
  const response = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: ANON_KEY,
      Authorization: `Bearer ${accessToken || ANON_KEY}`,
    },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => ({})) };
}

async function token(user) {
  return (await user.client.auth.getSession()).data.session.access_token;
}

test("SEC-01 [FR-1][NFR-Security] public sign-up is turned off (invite-only)", async () => {
  const { data, error } = await anonClient().auth.signUp({
    email: `e2e-${RUN_ID}-signup@ceoxb.test`, password: "Str0ng-password!",
  });
  assert.ok(error, "sign-up should be refused");
  assert.equal(data.user, null);
});

test("SEC-02 [NFR-Privacy] visitors cannot read any private table", async () => {
  const anon = anonClient();
  for (const table of ["profiles", "applications", "user_roles", "ceoxb_direct_messages",
    "ceoxb_announcements", "ceoxb_resources", "ceoxb_monthly_updates", "ceoxb_cohorts"]) {
    const { data, error } = await anon.from(table).select("*").limit(1);
    assert.ok(error || data.length === 0, `${table} leaked ${JSON.stringify(data)}`);
  }
});

test("SEC-03 [FR-1][NFR-Security] applications cannot be inserted directly, only through the captcha function", async () => {
  const { error } = await anonClient().from("applications").insert({
    first_name: "x", last_name: "x", title: "x", email: `e2e-${RUN_ID}-direct@ceoxb.test`,
    linkedin_url: "https://x", phone: "1", city: "x", country: "x", company_name: "x",
    company_website: "https://x", company_country: "x", industry: "x", funding: "x",
    funding_stage: "x", number_of_employees: "x",
  });
  assert.ok(error);
});

test("SEC-04 [FR-1][NFR-Security] the live application function rejects bad captchas and missing fields; the honeypot saves nothing", async () => {
  const form = {
    firstName: "E2E", lastName: "Bot", title: "CEO", email: `e2e-${RUN_ID}-bot@ceoxb.test`,
    url: "https://linkedin.com/in/x", phoneNumber: "1", city: "x", country: "x",
    companyName: "x", website: "https://x.example", companyCountry: "x", companyIndustry: "x",
    funding: "x", fundingStage: "x", numberOfEmployees: "x",
  };
  const badCaptcha = await callFunction("submit-application", { ...form, captchaToken: "fake-token" });
  assert.equal(badCaptcha.status, 400);
  assert.match(badCaptcha.body.error, /not a robot/);

  const missing = await callFunction("submit-application", { ...form, companyName: "" , captchaToken: "x" });
  assert.equal(missing.status, 400);

  const honeypot = await callFunction("submit-application", { ...form, company_fax: "bot", captchaToken: "x" });
  assert.equal(honeypot.status, 200);

  const { data } = await serviceClient().from("applications").select("id").eq("email", form.email);
  assert.equal(data.length, 0, "nothing was saved");
});

test("SEC-05 [FR-2][NFR-Security] only admins can approve applications or resend invites", async () => {
  assert.equal((await callFunction("approve-application", { applicationId: 1, decision: "approve" })).status, 401);
  assert.equal((await callFunction("approve-application", { applicationId: 1, decision: "approve" }, await token(users.a))).status, 403);
  assert.equal((await callFunction("admin-members", { action: "resend_invite", userId: users.b.id }, await token(users.a))).status, 403);
  assert.equal((await callFunction("approve-application", { applicationId: 1, decision: "approve" }, await token(users.expert))).status, 403);
});

test("SEC-06 [FR-3][NFR-Privacy] signed-in accounts that are not approved see nothing", async () => {
  const client = users.pending.client;
  assert.equal((await client.rpc("is_member")).data, false);
  assert.equal((await client.from("profiles").select("id")).data.length, 0);
  assert.equal((await client.from("ceoxb_announcements").select("id")).data.length, 0);
});

test("SEC-07 [NFR-Security] members cannot give themselves a different role", async () => {
  await users.a.client.from("user_roles").update({ role: "admin" }).eq("user_id", users.a.id);
  const { error: insertError } = await users.c.client.from("user_roles").insert({ user_id: users.pending.id, role: "member" });
  const { data } = await serviceClient().from("user_roles").select("user_id, role").in("user_id", [users.a.id, users.pending.id]);
  assert.ok(insertError, "granting a role to someone else is refused");
  assert.deepEqual(data, [{ user_id: users.a.id, role: "member" }]);
});

test("SEC-08 [FR-5][NFR-Privacy] direct messages are visible only to the two people in the conversation", async () => {
  const visible = async (user) => (await user.client.from("ceoxb_direct_messages").select("body")).data.length;
  assert.equal(await visible(users.a), 1);
  assert.equal(await visible(users.b), 1);
  assert.equal(await visible(users.c), 0, "another member");
  assert.equal(await visible(users.admin), 0, "admins cannot read members' messages");
  assert.equal(await visible(users.expert), 0, "experts");
});

test("SEC-09 [FR-5][NFR-Privacy] live message updates reach only the participants", async () => {
  const received = { b: [], c: [], anon: [] };
  const listen = (client, key) => new Promise((resolve) => {
    const channel = client.channel(`sec-${key}-${RUN_ID}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "ceoxb_direct_messages" },
        (payload) => received[key].push(payload.new))
      .subscribe((status) => { if (status === "SUBSCRIBED") resolve(channel); });
  });

  // Realtime checks access with the signed-in user's token
  for (const user of [users.b, users.c]) {
    user.client.realtime.setAuth(await token(user));
  }
  const anon = anonClient();
  const channels = await Promise.all([listen(users.b.client, "b"), listen(users.c.client, "c"), listen(anon, "anon")]);
  await new Promise((r) => setTimeout(r, 3000));

  await users.a.client.from("ceoxb_direct_messages").insert({ conversation_id: conversationId, body: "live secret" });
  // Live delivery can be slow on a busy server, so wait up to 10 s for the recipient
  for (let waited = 0; waited < 10000 && !received.b.length; waited += 500) {
    await new Promise((r) => setTimeout(r, 500));
  }
  await new Promise((r) => setTimeout(r, 2000)); // give a leak time to show up too

  for (const channel of channels) await channel.unsubscribe();
  anon.realtime.disconnect();
  assert.ok(received.b.some((m) => m.body === "live secret"), "the recipient gets it live");
  assert.equal(received.c.length, 0, "other members get nothing");
  assert.equal(received.anon.length, 0, "visitors get nothing");
});

test("SEC-10 [FR-4][NFR-Security] profile pictures are private: public links fail, members get expiring signed links", async () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const path = `${users.a.id}/avatar.png`;
  const upload = await users.a.client.storage.from("avatars").upload(path, png, { contentType: "image/png", upsert: true });
  assert.equal(upload.error, null, upload.error?.message);

  const wrongFolder = await users.a.client.storage.from("avatars").upload(`${users.b.id}/avatar.png`, png, { contentType: "image/png" });
  assert.ok(wrongFolder.error, "uploading into another member's folder is refused");

  const notImage = await users.a.client.storage.from("avatars").upload(`${users.a.id}/x.html`, Buffer.from("<script>"), { contentType: "text/html" });
  assert.ok(notImage.error, "only images are accepted");

  const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/avatars/${path}`;
  assert.notEqual((await fetch(publicUrl)).status, 200, "public link must not work");

  const { data: signed } = await users.b.client.storage.from("avatars").createSignedUrl(path, 60);
  assert.equal((await fetch(signed.signedUrl)).status, 200, "a member can view it through a signed link");

  const pendingSigned = await users.pending.client.storage.from("avatars").createSignedUrl(path, 60);
  assert.ok(pendingSigned.error || !pendingSigned.data?.signedUrl, "non-members cannot get a link");
});

test("SEC-11 [NFR-Privacy] experts (guest speakers) cannot see members, check-ins or messages", async () => {
  const client = users.expert.client;
  assert.equal((await client.rpc("is_member")).data, false);
  assert.equal((await client.from("profiles").select("id")).data.length, 0);
  assert.equal((await client.from("ceoxb_monthly_updates").select("user_id")).data.length, 0);
  assert.equal((await client.from("ceoxb_direct_messages").select("id")).data.length, 0);
});

test("SEC-12 [NFR-Security] the live site sends security headers (no framing, no sniffing, HTTPS only)", async () => {
  const response = await fetch(PRODUCTION_URL + "/index.html", { redirect: "follow" });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.match(response.headers.get("content-security-policy") || "", /frame-ancestors 'none'/);
  assert.match(response.headers.get("strict-transport-security") || "", /max-age=\d+/);
  assert.ok(response.headers.get("referrer-policy"));
});
