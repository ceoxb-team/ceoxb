// System tests for the admin tools (FR-7, FR-11, FR-14): announcements,
// learning resources, member roles, removing access and cohorts.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serviceClient, createTestUser, cleanupTestData } from "../lib/supa.mjs";
import { RUN_ID } from "../lib/env.mjs";
import { ensureServer, launch, newPage, closePage, shot, realPeople, url, signIn, signInToDashboard } from "../lib/browser.mjs";

let stopServer, browser, admin, member, leaving;

before(async () => {
  stopServer = await ensureServer();
  browser = await launch();
  admin = await createTestUser("at-admin", "admin", `E2E Admin ${RUN_ID}`);
  member = await createTestUser("at-member", "member", `E2E Jordan ${RUN_ID}`);
  leaving = await createTestUser("at-leaving", "member", `E2E Casey ${RUN_ID}`);
});

after(async () => {
  await browser?.close();
  stopServer?.();
  await cleanupTestData();
});

async function adminPage(hash) {
  const page = await newPage(browser);
  await signInToDashboard(page, admin);
  await page.goto(url(`/admin.html#${hash}`));
  return page;
}

test("ST-23 [FR-11][S13][S4] an admin posts an announcement and members see it on their dashboard", async () => {
  const title = `[E2E] Welcome dinner ${RUN_ID}`;
  const page = await adminPage("announcements");
  await page.fill("#announcement-title", title);
  await page.fill("#announcement-body", "Join us Friday at 7 pm.");
  await page.click("#announcement-submit");
  await page.locator("#announcements-list", { hasText: title }).waitFor({ timeout: 15000 });
  await shot(page, "ST-23a-admin-announcement");
  await closePage(page, "ST-23");

  const memberPage = await newPage(browser);
  await signInToDashboard(memberPage, member);
  await memberPage.locator("#announcements-feed", { hasText: title }).waitFor({ timeout: 15000 });
  await shot(memberPage, "ST-23b-member-sees-announcement");
  await closePage(memberPage, "ST-23b");
});

test("ST-24 [FR-14][S13][S9] an admin adds a learning resource and members see it on Learn", async () => {
  const title = `[E2E] Hiring guide ${RUN_ID}`;
  const page = await adminPage("resources");
  await page.fill("#resource-title", title);
  await page.fill("#resource-url", "https://hbr.org/topic/hiring");
  await page.selectOption("#resource-category", "Leadership");
  await page.fill("#resource-description", "A short guide to hiring executives.");
  await page.click("#resource-submit");
  await page.locator("#resources-list", { hasText: title }).waitFor({ timeout: 15000 });
  await shot(page, "ST-24a-admin-resource");
  await closePage(page, "ST-24");

  const memberPage = await newPage(browser);
  await signInToDashboard(memberPage, member);
  await memberPage.goto(url("/learn.html"));
  const card = memberPage.locator("#resource-grid", { hasText: title });
  await card.waitFor({ timeout: 15000 });
  assert.equal(await memberPage.locator(`#resource-grid a[href='https://hbr.org/topic/hiring']`).count() > 0, true);
  await shot(memberPage, "ST-24b-member-learn");
  await closePage(memberPage, "ST-24b");
});

test("ST-25 [FR-14][NFR-Security][S13] resources with insecure (http) links are refused", async () => {
  const title = `[E2E] Insecure ${RUN_ID}`;
  const page = await adminPage("resources");
  await page.fill("#resource-title", title);
  await page.fill("#resource-url", "http://insecure.example");
  await page.selectOption("#resource-category", "Finance");
  await page.click("#resource-submit");
  await page.waitForTimeout(2000);
  const { data } = await serviceClient().from("ceoxb_resources").select("id").eq("title", title);
  assert.equal(data.length, 0);
  await shot(page, "ST-25-insecure-link-refused");
  await closePage(page, "ST-25");
});

test("ST-26 [FR-11][S13] an admin changes a member's role in the Members list", async () => {
  const page = await adminPage("members");
  const row = page.locator("#members-list tr", { hasText: member.email });
  await row.waitFor({ timeout: 15000 });
  await row.locator("select").selectOption("facilitator");
  await page.waitForFunction(() => !/Saving|Changing/i.test(document.querySelector("#members-status").textContent));
  await page.waitForTimeout(1500);
  await shot(page, "ST-26-role-changed", realPeople(page));
  const { data } = await serviceClient().from("user_roles").select("role").eq("user_id", member.id).single();
  assert.equal(data.role, "facilitator");
  await closePage(page, "ST-26");
});

test("ST-27 [FR-11][NFR-Security][S13] an admin removes a member's access and they can no longer get in", async () => {
  const page = await adminPage("members");
  const row = page.locator("#members-list tr", { hasText: leaving.email });
  await row.waitFor({ timeout: 15000 });
  await row.locator("button", { hasText: "Remove access" }).click();
  await row.waitFor({ state: "detached", timeout: 15000 });
  await closePage(page, "ST-27");

  const { data } = await serviceClient().from("user_roles").select("role").eq("user_id", leaving.id);
  assert.equal(data.length, 0);

  const theirPage = await newPage(browser);
  await signIn(theirPage, leaving);
  await theirPage.waitForFunction(() => /approved/i.test(document.querySelector("#auth-message")?.textContent || ""), null, { timeout: 20000 });
  await shot(theirPage, "ST-27-access-removed");
  await closePage(theirPage, "ST-27b");
});

test("ST-28 [FR-7][S15] an admin creates a cohort and assigns a member to it", async () => {
  const name = `[E2E] Spring cohort ${RUN_ID}`;
  const page = await newPage(browser);
  await signInToDashboard(page, admin);
  await page.goto(url("/cohorts.html#cohort-admin-panel"));
  // The form only works once the admin panel has loaded its menus
  await page.locator(`#assign-member option[value='${member.id}']`).waitFor({ state: "attached", timeout: 20000 });
  await page.fill("#new-cohort-name", name);
  await page.click("#create-cohort-form button[type=submit]");
  await page.locator("#cohort-admin-status", { hasText: "Cohort created" }).waitFor({ timeout: 15000 });
  // The page asks the admin to reload so the new cohort appears in the menus
  await page.reload();
  await page.locator(`#assign-member option[value='${member.id}']`).waitFor({ state: "attached", timeout: 20000 });
  const option = page.locator("#assign-cohort option", { hasText: name });
  await option.waitFor({ state: "attached", timeout: 15000 });
  await page.selectOption("#assign-cohort", await option.getAttribute("value"));
  await page.locator(`#assign-member option[value='${member.id}']`).waitFor({ state: "attached", timeout: 15000 });
  await page.selectOption("#assign-member", member.id);
  await page.click("#assign-cohort-form button[type=submit]");
  await page.waitForFunction(() => document.querySelector("#cohort-admin-status").textContent.trim() !== "" &&
    !/Cohort created/.test(document.querySelector("#cohort-admin-status").textContent), null, { timeout: 15000 });
  await shot(page, "ST-28-cohort-assigned", realPeople(page));

  const db = serviceClient();
  const { data: cohort } = await db.from("ceoxb_cohorts").select("id").eq("name", name).single();
  const { data: members } = await db.from("ceoxb_cohort_members").select("user_id").eq("cohort_id", cohort.id);
  assert.deepEqual(members.map((m) => m.user_id), [member.id]);
  await closePage(page, "ST-28");
});
