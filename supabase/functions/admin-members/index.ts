// Admin member tools (admin.html → Members): resends the set-password email
// to approved members who haven't finished setting up their account.
// Only signed-in admins can use it.

import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Server-side site address, never the admin's own browser
const setPasswordUrl =
  (Deno.env.get("SITE_URL") ?? "").replace(/\/+$/, "") +
  "/onboarding_files/set-password.html";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return reply(405, { error: "Method not allowed." });
  }

  if (!Deno.env.get("SITE_URL")) {
    console.error("SITE_URL is not set.");
    return reply(500, { error: "This isn't set up yet." });
  }

  const admin = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } },
  );

  const token = (request.headers.get("authorization") ?? "")
    .replace(/^Bearer\s+/i, "");
  const { data: auth } = await admin.auth.getUser(token);
  const caller = auth?.user;

  if (!caller) {
    return reply(401, { error: "Please sign in again." });
  }

  const { data: callerRole } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", caller.id)
    .maybeSingle();

  if (callerRole?.role !== "admin") {
    return reply(403, { error: "Only admins can manage members." });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return reply(400, { error: "Invalid request." });
  }

  const userId = body?.userId;

  if (body?.action !== "resend_invite" ||
      typeof userId !== "string" || !uuidPattern.test(userId)) {
    return reply(400, { error: "Invalid request." });
  }

  // Only approved members can be re-invited
  const { data: role } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .maybeSingle();

  if (!role) {
    return reply(404, { error: "That member wasn't found." });
  }

  const { data: found, error: lookupError } = await admin.auth.admin
    .getUserById(userId);
  const member = found?.user;

  if (lookupError || !member?.email) {
    return reply(404, { error: "That member wasn't found." });
  }

  const { data: setUp, error: setUpError } = await admin.rpc(
    "ceoxb_member_is_set_up",
    { target: userId },
  );

  if (setUpError) {
    console.error("Set-up check failed:", setUpError.code, setUpError.message);
    return reply(500, { error: "Unable to check this member right now." });
  }

  if (setUp === true) {
    return reply(409, {
      error: "This member has already set up their account.",
    });
  }

  // Protect the shared email limit: one resend per member every 10 minutes
  const lastSent = [member.invited_at, member.recovery_sent_at]
    .filter(Boolean)
    .map((value) => new Date(value as string).getTime())
    .reduce((latest, time) => Math.max(latest, time), 0);

  if (Date.now() - lastSent < 10 * 60 * 1000) {
    return reply(429, {
      error: "An email was sent to this member in the last 10 minutes. Please wait before resending.",
    });
  }

  // Not yet accepted: send the invite again. Accepted but never finished:
  // send a set-password link instead.
  const { error: sendError } = member.email_confirmed_at
    ? await admin.auth.resetPasswordForEmail(member.email, {
      redirectTo: setPasswordUrl,
    })
    : await admin.auth.admin.inviteUserByEmail(member.email, {
      redirectTo: setPasswordUrl,
    });

  if (sendError) {
    console.error("Resend failed:", sendError.status, sendError.message);
    return reply(500, {
      error: "Unable to send the email right now. Please try again later.",
    });
  }

  return reply(200, { ok: true });
});
