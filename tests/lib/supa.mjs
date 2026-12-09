// Supabase clients and temporary test accounts.
// Every test account uses the address e2e-<run>-<label>@ceoxb.test (the
// .test domain never receives email) and is deleted after the tests.
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, ANON_KEY, SERVICE_KEY, RUN_ID } from "./env.mjs";

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

export function anonClient() {
  return createClient(SUPABASE_URL, ANON_KEY, noSession);
}

export function serviceClient() {
  return createClient(SUPABASE_URL, SERVICE_KEY, noSession);
}

export const TEST_EMAIL_PATTERN = /^e2e-[a-z0-9]+-[a-z0-9-]+@ceoxb\.test$/;

// Creates a confirmed account with an optional role and returns it with a
// client that is already signed in as that person
export async function createTestUser(label, role, name) {
  const admin = serviceClient();
  const email = `e2e-${RUN_ID}-${label}@ceoxb.test`;
  const password = "T3st-" + crypto.randomBytes(9).toString("base64url");
  const displayName = name || `E2E ${label}`;

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name: displayName },
  });
  if (error) throw new Error(`createUser ${label}: ${error.message}`);

  const id = data.user.id;

  if (role) {
    const { error: roleError } = await admin
      .from("user_roles").upsert({ user_id: id, role });
    if (roleError) throw new Error(`role ${label}: ${roleError.message}`);
  }

  // Give the profile a name so it shows up like a real member
  await admin.from("profiles").update({ name: displayName }).eq("id", id);

  const client = anonClient();
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw new Error(`signIn ${label}: ${signInError.message}`);

  return { id, email, password, name: displayName, role, client };
}

// Deletes every test account and test record (this run and any left over
// from an interrupted run)
export async function cleanupTestData() {
  const admin = serviceClient();
  const removed = { users: 0, applications: 0, announcements: 0, resources: 0 };

  await admin.from("ceoxb_announcements").delete({ count: "exact" })
    .like("title", "[E2E]%").then((r) => { removed.announcements = r.count || 0; });
  await admin.from("ceoxb_resources").delete({ count: "exact" })
    .like("title", "[E2E]%").then((r) => { removed.resources = r.count || 0; });
  await admin.from("ceoxb_cohorts").delete().like("name", "[E2E]%");
  await admin.from("applications").delete({ count: "exact" })
    .or("email.like.ceoxb.invites+e2e-%,email.like.e2e-%@ceoxb.test")
    .then((r) => { removed.applications = r.count || 0; });

  // Profile photos uploaded by test accounts
  const removePhotos = async (ids) => {
    for (const id of ids) {
      const { data: files } = await admin.storage.from("avatars").list(id);
      if (files?.length) await admin.storage.from("avatars").remove(files.map((f) => `${id}/${f.name}`));
    }
  };

  for (let page = 1; page <= 10; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !data) break;

    const targets = data.users.filter((user) =>
      TEST_EMAIL_PATTERN.test(user.email || "") ||
      /^ceoxb\.invites\+e2e-[a-z0-9-]+@gmail\.com$/.test(user.email || ""));

    await removePhotos(targets.map((user) => user.id));

    for (const user of targets) {
      // The role guard only applies to signed-in users, so the service
      // role can remove test roles; then delete the account itself
      await admin.from("user_roles").delete().eq("user_id", user.id);
      const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
      if (!deleteError) removed.users++;
    }

    if (data.users.length < 200) break;
  }

  return removed;
}
