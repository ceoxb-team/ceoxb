// Switches the live submit-application function between the real reCAPTCHA
// secret and Google's public test secret, so the browser test can submit a
// real application (ST-04). Always switch back with "off".
//   node tools/captcha-mode.mjs on|off
// Needs SUPABASE_ACCESS_TOKEN, and RECAPTCHA_SECRET_KEY (the real secret)
// to restore it.
import { PROJECT_REF, SUPABASE_URL, ANON_KEY, windowsUserVariable } from "../lib/env.mjs";

// Published by Google for automated tests: always passes
// (https://developers.google.com/recaptcha/docs/faq)
const GOOGLE_TEST_SECRET = "6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe";

async function setSecret(value) {
  const token = windowsUserVariable("SUPABASE_ACCESS_TOKEN");
  if (!token) throw new Error("SUPABASE_ACCESS_TOKEN is not set");
  const response = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/secrets`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify([{ name: "RECAPTCHA_SECRET_KEY", value }]),
  });
  if (!response.ok) throw new Error(`Setting the secret failed: ${response.status} ${await response.text()}`);
}

async function fakeTokenRejected() {
  const response = await fetch(`${SUPABASE_URL}/functions/v1/submit-application`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` },
    body: JSON.stringify({ firstName: "x", lastName: "x", title: "x", email: "e2e-check@ceoxb.test",
      url: "https://x", phoneNumber: "1", city: "x", country: "x", companyName: "x", website: "https://x",
      companyCountry: "x", companyIndustry: "x", funding: "x", fundingStage: "x", numberOfEmployees: "x",
      captchaToken: "definitely-not-a-real-token" }),
  });
  return response.status === 400;
}

export async function captchaTestMode(on) {
  if (on) {
    if (!windowsUserVariable("RECAPTCHA_SECRET_KEY")) {
      throw new Error("RECAPTCHA_SECRET_KEY (the real secret) must be set so it can be restored afterwards");
    }
    await setSecret(GOOGLE_TEST_SECRET);
    await new Promise((r) => setTimeout(r, 15000)); // let the function pick up the change
    return;
  }

  await setSecret(windowsUserVariable("RECAPTCHA_SECRET_KEY"));
  // Confirm the real secret is back: fake tokens must be refused again
  for (let i = 0; i < 12; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    if (await fakeTokenRejected()) return;
  }
  throw new Error("The real captcha secret may not be active: a fake token was not rejected. Check Supabase secrets.");
}

if (process.argv[1] && process.argv[1].endsWith("captcha-mode.mjs")) {
  const mode = process.argv[2];
  if (mode !== "on" && mode !== "off") {
    console.error("usage: node tools/captcha-mode.mjs on|off");
    process.exit(1);
  }
  await captchaTestMode(mode === "on");
  console.log(mode === "on" ? "Captcha test mode ON (remember to turn it off)" : "Real captcha secret restored and verified");
}
