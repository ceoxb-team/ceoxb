// System tests for applying and being approved (FR-1, FR-2, FR-3):
// the full journey from the home page to a new member's first sign-in.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serviceClient, createTestUser, cleanupTestData } from "../lib/supa.mjs";
import { RUN_ID, BASE_URL } from "../lib/env.mjs";
import { ensureServer, launch, newPage, closePage, saveCoverage, shot, realPeople, url, signIn, signInToDashboard } from "../lib/browser.mjs";

const CAPTCHA_TEST_MODE = process.env.CAPTCHA_TEST_MODE === "1";
const GOOGLE_TEST_SITE_KEY = "6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI";
// Invite emails go to the project's own inbox (plus-address), never a stranger
const applicantEmail = `ceoxb.invites+e2e-${RUN_ID}@gmail.com`;
const declinedEmail = `e2e-${RUN_ID}-declined@ceoxb.test`;

let stopServer, browser, admin;

before(async () => {
  stopServer = await ensureServer();
  browser = await launch();
  admin = await createTestUser("app-admin", "admin", "E2E Admin");
});

after(async () => {
  await browser?.close();
  stopServer?.();
  await cleanupTestData();
});

const applicationRow = {
  first_name: "E2E", last_name: "Applicant", title: "CEO", linkedin_url: "https://www.linkedin.com/in/e2e",
  phone: "555-0100", city: "Irvine", country: "USA", company_name: "E2E Robotics",
  company_website: "https://e2e.example", company_country: "USA", industry: "Technology",
  funding: "$1M", funding_stage: "Seed", number_of_employees: "1-10",
};

// Fills every field of the current onboarding form with sensible values
async function fillStep(page, email) {
  await page.waitForSelector("form");
  for (const input of await page.locator("form input:visible").all()) {
    const type = await input.getAttribute("type");
    const id = await input.getAttribute("id");
    if (type === "radio" || type === "checkbox" || id === "company-fax") continue;
    const value = type === "email" ? email
      : type === "url" ? (id === "url" ? "https://www.linkedin.com/in/e2e" : "https://e2e.example")
      : type === "tel" ? "555-0100" : "E2E " + (id || "value");
    await input.fill(value);
  }
  const radios = await page.locator("form input[type=radio]").all();
  const done = new Set();
  for (const radio of radios) {
    const name = await radio.getAttribute("name");
    if (done.has(name)) continue;
    done.add(name);
    await radio.check({ force: true });
  }
}

test("ST-01 [FR-1][S1] the home page loads and links to the application", async () => {
  const page = await newPage(browser);
  await page.goto(url("/index.html"));
  await shot(page, "ST-01-home");
  assert.ok(await page.locator("a[href*='create-account']").count() > 0, "an Apply link is on the home page");
  await closePage(page, "ST-01");
});

test("ST-02 [FR-1][S2][S12] an applicant completes every step and sees their answers before submitting", async () => {
  const page = await newPage(browser);
  await page.goto(url("/onboarding_files/create-account.html"));
  assert.equal(await page.locator("#continue").isDisabled(), true, "Continue is disabled until required fields are filled");
  await fillStep(page, applicantEmail);
  await shot(page, "ST-02a-create-account");
  await page.click("#continue");

  await page.waitForURL(/get-started/);
  await page.click("a[href='company-info.html']");
  for (const next of [/funding/, /employees/, /application-review/]) {
    await fillStep(page, applicantEmail);
    await page.click("form button[type=submit]");
    await page.waitForURL(next);
  }

  await page.waitForSelector("#application-summary p");
  const summary = await page.textContent("#application-summary");
  await shot(page, "ST-02b-review");
  assert.match(summary, new RegExp(applicantEmail.replace(/[+.]/g, "\\$&")));
  assert.doesNotMatch(summary, /Not provided/, "every answer was carried through the steps");
  await closePage(page, "ST-02");
});

test("ST-03 [FR-1][NFR-Security][S12] submitting without ticking \"I'm not a robot\" shows an error and saves nothing", async () => {
  const page = await newPage(browser);
  await page.goto(url("/onboarding_files/create-account.html"));
  await page.evaluate((email) => {
    const answers = { firstName: "E2E", lastName: "NoCaptcha", title: "CEO", email, url: "https://www.linkedin.com/in/e2e",
      phoneNumber: "555", city: "Irvine", country: "USA", companyName: "x", website: "https://x.example",
      companyCountry: "USA", companyIndustry: "Tech", funding: "$1M", fundingStage: "Seed", numberOfEmployees: "1-10" };
    for (const [k, v] of Object.entries(answers)) sessionStorage.setItem(k, v);
  }, `e2e-${RUN_ID}-nocaptcha@ceoxb.test`);
  await page.goto(url("/onboarding_files/application-review.html"));
  await page.click("#submit-application");
  await page.waitForFunction(() => /not a robot/i.test(document.querySelector("#application-status").textContent));
  await shot(page, "ST-03-captcha-required");
  const { data } = await serviceClient().from("applications").select("id").eq("email", `e2e-${RUN_ID}-nocaptcha@ceoxb.test`);
  assert.equal(data.length, 0);
  await closePage(page, "ST-03");
});

test("ST-04 [FR-1][S12] a real submission with the captcha reaches the thank-you page and is saved as pending",
  { skip: CAPTCHA_TEST_MODE ? false : "run with --captcha (uses Google's test captcha keys)" }, async () => {
    const page = await newPage(browser);
    await page.route("**/application-review*", async (route) => {
      const response = await route.fetch();
      const html = (await response.text()).replace(/data-sitekey="[^"]+"/, `data-sitekey="${GOOGLE_TEST_SITE_KEY}"`);
      await route.fulfill({ response, body: html });
    });
    await page.goto(url("/onboarding_files/create-account.html"));
    await page.evaluate(([email, row]) => {
      const answers = { firstName: row.first_name, lastName: row.last_name, title: row.title, email,
        url: row.linkedin_url, phoneNumber: row.phone, city: row.city, country: row.country,
        companyName: row.company_name, website: row.company_website, companyCountry: row.company_country,
        companyIndustry: row.industry, funding: row.funding, fundingStage: row.funding_stage,
        numberOfEmployees: row.number_of_employees };
      for (const [k, v] of Object.entries(answers)) sessionStorage.setItem(k, v);
    }, [applicantEmail, applicationRow]);
    await page.goto(url("/onboarding_files/application-review.html"));
    const captcha = page.frameLocator("iframe[title='reCAPTCHA']");
    await captcha.locator("#recaptcha-anchor").click();
    await captcha.locator("#recaptcha-anchor[aria-checked='true']").waitFor({ timeout: 15000 });
    await shot(page, "ST-04a-captcha-ticked");
    await page.click("#submit-application");
    await page.waitForURL(/additional-info/, { timeout: 20000 });
    await shot(page, "ST-04b-thank-you");

    const { data } = await serviceClient().from("applications").select("status").eq("email", applicantEmail);
    assert.deepEqual(data, [{ status: "pending" }]);
    await closePage(page, "ST-04");
  });

test("ST-05 [FR-2][FR-11][S13] an admin approves the application, which creates the account and emails an invite", async () => {
  const db = serviceClient();
  // Without --captcha, add the application the way the Edge Function would
  const existing = await db.from("applications").select("id").eq("email", applicantEmail);
  if (!existing.data.length) {
    const { error } = await db.from("applications").insert({ ...applicationRow, email: applicantEmail });
    assert.equal(error, null, error?.message);
  }

  const page = await newPage(browser);
  await signInToDashboard(page, admin);
  await page.goto(url("/admin.html"));
  const card = page.locator(".admin-application", { hasText: applicantEmail });
  await card.waitFor();
  await shot(page, "ST-05a-admin-pending", realPeople(page));
  await card.locator(".admin-approve").click();
  await page.waitForFunction(() => /approved|invite/i.test(document.querySelector("#admin-status").textContent), null, { timeout: 30000 });
  await shot(page, "ST-05b-admin-approved", realPeople(page));

  const { data: app } = await db.from("applications").select("status, user_id, reviewed_by").eq("email", applicantEmail).single();
  assert.equal(app.status, "approved");
  assert.equal(app.reviewed_by, admin.id);
  const { data: role } = await db.from("user_roles").select("role").eq("user_id", app.user_id).single();
  assert.equal(role.role, "member");
  await closePage(page, "ST-05");
});

test("ST-06 [FR-2][FR-3][S14] the invite link opens Set password, and the new member signs in", async () => {
  const db = serviceClient();
  let link = await db.auth.admin.generateLink({ type: "invite", email: applicantEmail });
  if (link.error) link = await db.auth.admin.generateLink({ type: "recovery", email: applicantEmail });
  assert.equal(link.error, null, link.error?.message);

  // Follow the link like an email client would, then open the page it
  // redirects to on the site under test
  const response = await fetch(link.data.properties.action_link, { redirect: "manual" });
  const landing = new URL(response.headers.get("location"));
  assert.match(landing.hash, /access_token=/);
  const target = BASE_URL + "/onboarding_files/set-password.html" + landing.hash;

  const page = await newPage(browser);
  await page.goto(target);
  await page.waitForSelector("#new-password:not([disabled])");
  await shot(page, "ST-06a-set-password");
  await page.fill("#new-password", "E2E-new-pass-123");
  await page.fill("#confirm-password", "E2E-new-pass-123");
  // The browser drops a page's coverage once it navigates away, so record
  // it now (the invite-link checks have run; the save step is not counted)
  await saveCoverage(page, "ST-06-set-password");
  await page.click("#save-password");
  await page.waitForURL(/dashboard/, { timeout: 20000 });
  await page.waitForLoadState("networkidle");
  await shot(page, "ST-06b-first-dashboard");
  await closePage(page, "ST-06");

  // And they can sign in again later with that password
  const again = await newPage(browser);
  await signInToDashboard(again, { email: applicantEmail, password: "E2E-new-pass-123" });
  await closePage(again, "ST-06-again");
});

test("ST-07 [FR-2][S13] an admin declines an application: no account is created", async () => {
  const db = serviceClient();
  await db.from("applications").insert({ ...applicationRow, last_name: "Declined", email: declinedEmail });

  const page = await newPage(browser);
  await signInToDashboard(page, admin);
  await page.goto(url("/admin.html"));
  const card = page.locator(".admin-application", { hasText: declinedEmail });
  await card.waitFor();
  await card.locator(".admin-decline").click();
  await card.waitFor({ state: "detached", timeout: 20000 });

  const { data } = await db.from("applications").select("status, user_id").eq("email", declinedEmail).single();
  assert.equal(data.status, "declined");
  assert.equal(data.user_id, null);
  await page.click("#tab-reviewed");
  await page.locator(".admin-application", { hasText: declinedEmail }).waitFor();
  await shot(page, "ST-07-admin-reviewed", realPeople(page));
  await closePage(page, "ST-07");
});

test("ST-08 [FR-3][NFR-Security][S3][S11] a signed-in account that is not approved is turned away", async () => {
  const pending = await createTestUser("app-pending", null, "E2E Pending");
  const page = await newPage(browser);
  await signIn(page, pending);
  await page.waitForFunction(() => /approved/i.test(document.querySelector("#auth-message")?.textContent || ""), null, { timeout: 20000 });
  await shot(page, "ST-08-not-approved");
  assert.doesNotMatch(page.url(), /dashboard/);
  await page.goto(url("/dashboard.html"));
  await page.waitForURL(/signin/);
  await closePage(page, "ST-08");
});
