// Unit tests for the submit-application Edge Function (FR-1): field
// checks, honeypot, captcha and rate-limit handling, with fake services.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadEdgeFunction, fakeSupabase, jsonRequest } from "../lib/source.mjs";

const validForm = {
  firstName: "Ada", lastName: "Lovelace", title: "CEO", email: "ada@example.com",
  url: "https://www.linkedin.com/in/ada", phoneNumber: "555-0100", city: "Irvine",
  country: "USA", companyName: "Analytical Engines", website: "https://example.com",
  companyCountry: "USA", companyIndustry: "Technology", funding: "$1M",
  fundingStage: "Seed", numberOfEmployees: "1-10", captchaToken: "token-from-browser",
};

function setup({ captcha = true, insertError = null, secret = "test-secret" } = {}) {
  const db = fakeSupabase({ tables: { applications: [{ data: null, error: insertError }] } });
  const captchaCalls = [];
  const handler = loadEdgeFunction("submit-application", {
    env: secret ? { RECAPTCHA_SECRET_KEY: secret, SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k" } : {},
    createClient: () => db,
    fetch: async (url, options) => {
      captchaCalls.push({ url, body: options.body.toString() });
      return new Response(JSON.stringify({ success: captcha }), { status: 200 });
    },
  });
  return { handler, db, captchaCalls };
}

async function send(handler, body, options) {
  const response = await handler(jsonRequest(body, options));
  return { status: response.status, body: await response.json().catch(() => null) };
}

test("UT-13 [FR-1] a complete application with a valid captcha is saved", async () => {
  const { handler, db, captchaCalls } = setup();
  const result = await send(handler, validForm);
  assert.equal(result.status, 200);
  assert.equal(captchaCalls.length, 1);
  assert.match(captchaCalls[0].url, /google\.com\/recaptcha\/api\/siteverify/);
  const insert = db.calls.find((c) => c.table === "applications").ops.find((o) => o[0] === "insert")[1];
  assert.equal(insert.linkedin_url, validForm.url, "form keys are mapped to columns");
  assert.equal(insert.status, undefined, "applicants can never choose their own status");
});

test("UT-14 [FR-1] extra fields such as status are ignored", async () => {
  const { handler, db } = setup();
  await send(handler, { ...validForm, status: "approved", user_id: "x" });
  const insert = db.calls.find((c) => c.table === "applications").ops.find((o) => o[0] === "insert")[1];
  assert.equal("status" in insert, false);
  assert.equal("user_id" in insert, false);
});

test("UT-15 [FR-1] a missing required field is rejected before the captcha check", async () => {
  const { handler, captchaCalls } = setup();
  const result = await send(handler, { ...validForm, companyName: "   " });
  assert.equal(result.status, 400);
  assert.match(result.body.error, /Missing information/);
  assert.equal(captchaCalls.length, 0);
});

test("UT-16 [FR-1] fields over the length limit are rejected", async () => {
  const { handler } = setup();
  const result = await send(handler, { ...validForm, firstName: "x".repeat(101) });
  assert.equal(result.status, 400);
});

test("UT-17 [FR-1] an invalid email address is rejected", async () => {
  const { handler } = setup();
  const result = await send(handler, { ...validForm, email: "not-an-email" });
  assert.equal(result.status, 400);
  assert.match(result.body.error, /valid email/);
});

test("UT-18 [NFR-Security] a failed or missing captcha is rejected and nothing is saved", async () => {
  const failed = setup({ captcha: false });
  const r1 = await send(failed.handler, validForm);
  assert.equal(r1.status, 400);
  assert.match(r1.body.error, /not a robot/);
  assert.equal(failed.db.calls.length, 0);

  const missing = setup();
  const r2 = await send(missing.handler, { ...validForm, captchaToken: "" });
  assert.equal(r2.status, 400);
  assert.equal(missing.captchaCalls.length, 0);

  const huge = setup();
  const r3 = await send(huge.handler, { ...validForm, captchaToken: "x".repeat(10001) });
  assert.equal(r3.status, 400);
});

test("UT-19 [NFR-Security] the hidden honeypot field fakes success without saving", async () => {
  const { handler, db, captchaCalls } = setup();
  const result = await send(handler, { ...validForm, company_fax: "555-bot" });
  assert.equal(result.status, 200);
  assert.equal(db.calls.length, 0);
  assert.equal(captchaCalls.length, 0);
});

test("UT-20 [NFR-Security] database rate limits become a friendly 429 error", async () => {
  for (const code of ["RL001", "RL002"]) {
    const { handler } = setup({ insertError: { code, message: "Too many applications right now. Please try again later." } });
    const result = await send(handler, validForm);
    assert.equal(result.status, 429, code);
    assert.match(result.body.error, /Too many applications/);
  }
});

test("UT-21 [NFR-Errors] other failures return a generic message, not internal details", async () => {
  const { handler } = setup({ insertError: { code: "XX000", message: "secret internal detail" } });
  const result = await send(handler, validForm);
  assert.equal(result.status, 500);
  assert.doesNotMatch(result.body.error, /internal detail/);

  const notSetUp = setup({ secret: "" });
  assert.equal((await send(notSetUp.handler, validForm)).status, 500);
});

test("UT-22 [NFR-Security] only POST with valid JSON is accepted", async () => {
  const { handler } = setup();
  assert.equal((await handler(jsonRequest(null, { method: "GET" }))).status, 405);
  assert.equal((await handler(jsonRequest(null, { method: "OPTIONS" }))).status, 200);
  assert.equal((await send(handler, null, { raw: "{not json" })).status, 400);
});
