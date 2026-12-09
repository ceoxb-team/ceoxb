// System tests for the member pages (FR-4, FR-6, FR-7, FR-8, FR-9) and
// page access rules, driven through a real browser.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serviceClient, createTestUser, cleanupTestData } from "../lib/supa.mjs";
import path from "node:path";
import { RUN_ID, TESTS_DIR } from "../lib/env.mjs";
import { ensureServer, launch, newPage, closePage, shot, realPeople, url, signInToDashboard } from "../lib/browser.mjs";

let stopServer, browser;
const users = {};
const cohortName = `[E2E] Cohort ${RUN_ID}`;

before(async () => {
  stopServer = await ensureServer();
  browser = await launch();
  users.a = await createTestUser("mp-a", "member", `E2E Avery ${RUN_ID}`);
  users.b = await createTestUser("mp-b", "member", `E2E Blake ${RUN_ID}`);
  users.admin = await createTestUser("mp-admin", "admin", `E2E Admin ${RUN_ID}`);
  users.pending = await createTestUser("mp-pending", null, `E2E Pending ${RUN_ID}`);

  const db = serviceClient();
  const { data: cohort } = await db.from("ceoxb_cohorts").insert({ name: cohortName }).select("id").single();
  await db.from("ceoxb_cohort_members").insert([
    { cohort_id: cohort.id, user_id: users.a.id }, { cohort_id: cohort.id, user_id: users.b.id }]);
});

after(async () => {
  await browser?.close();
  stopServer?.();
  await cleanupTestData();
});

test("ST-09 [NFR-Security][S4] visitors who open a member page are sent to sign in (with and without .html)", async () => {
  const page = await newPage(browser);
  for (const path of ["/dashboard.html", "/messages", "/connect", "/admin.html"]) {
    await page.goto(url(path));
    await page.waitForURL(/signin/, { timeout: 15000 });
  }
  await shot(page, "ST-09-redirected-to-signin");
  await closePage(page, "ST-09");
});

test("ST-10 [FR-3][FR-11][S3][S4] members sign in to the dashboard; the Admin link and page are only for admins", async () => {
  const page = await newPage(browser);
  await signInToDashboard(page, users.a);
  await shot(page, "ST-10a-member-dashboard");
  assert.equal(await page.locator("a[href*='admin']:visible").count(), 0, "members see no Admin link");
  await page.goto(url("/admin.html"));
  await page.waitForURL(/dashboard/, { timeout: 15000 });
  await closePage(page, "ST-10");

  const adminPage = await newPage(browser);
  await signInToDashboard(adminPage, users.admin);
  await adminPage.locator(".account-menu, nav, header").first().waitFor();
  assert.ok(await adminPage.locator("a[href*='admin']").count() > 0, "admins get an Admin link");
  await closePage(adminPage, "ST-10-admin");
});

test("ST-11 [FR-8][S4] a member saves their monthly update (win, focus, ask)", async () => {
  const page = await newPage(browser);
  await signInToDashboard(page, users.a);
  await page.fill("#cohort-win", "Signed our first enterprise customer");
  await page.fill("#cohort-focus", "Hiring a head of sales");
  await page.fill("#cohort-ask", "Intros to sales leaders");
  await page.click("#cohort-update-form button[type=submit]");
  await page.waitForFunction(() => /saved/i.test(document.querySelector("#cohort-update-status")?.textContent || ""));
  await shot(page, "ST-11-monthly-update-saved");
  const { data } = await serviceClient().from("ceoxb_monthly_updates").select("win").eq("user_id", users.a.id);
  assert.equal(data[0].win, "Signed our first enterprise customer");
  await closePage(page, "ST-11");
});

test("ST-12 [FR-4][S5] a member uploads and crops a profile photo and edits their profile", async () => {
  const page = await newPage(browser);
  await signInToDashboard(page, users.a);
  await page.goto(url("/profile.html"));
  await page.waitForSelector("#edit-name");
  await page.waitForFunction(() => document.querySelector("#edit-name").value !== "");
  await page.fill("#edit-name", `E2E Avery ${RUN_ID}`);
  await page.fill("#edit-about", "Building robots for warehouses.");
  await page.setInputFiles("#profile-form input[type=file]", path.join(TESTS_DIR, "fixtures/avatar.png"));
  await page.locator("#crop-apply").click();
  await shot(page, "ST-12a-photo-cropped");
  await page.click("#profile-form button[type=submit]");
  await page.waitForFunction(() => /saved/i.test(document.querySelector("#profile-result").textContent), null, { timeout: 15000 });
  await shot(page, "ST-12b-profile-saved");
  const { data } = await serviceClient().from("profiles").select("about, avatar_url").eq("id", users.a.id).single();
  assert.equal(data.about, "Building robots for warehouses.");
  assert.match(data.avatar_url, new RegExp("^" + users.a.id + "/"), "the photo is stored privately in the member's own folder");
  await closePage(page, "ST-12");
});

test("ST-13 [FR-4][FR-6][NFR-Privacy][S6] the Connect directory lists approved members with complete profiles, never applicants, and search filters it", async () => {
  const page = await newPage(browser);
  await signInToDashboard(page, users.b);
  await page.goto(url("/connect.html"));
  // Only complete profiles (name and photo) are listed; Avery added a photo in ST-12
  await page.locator(".member-card", { hasText: users.a.name }).waitFor({ timeout: 15000 });
  assert.ok(await page.locator(".member-card", { hasText: users.a.name }).locator("img").count() > 0, "the photo loads through a signed link");
  assert.equal(await page.locator(".member-card", { hasText: users.pending.name }).count(), 0, "unapproved people are hidden");
  await page.fill("#member-search", users.a.name);
  await page.waitForTimeout(500);
  assert.equal(await page.locator(".member-card:visible").count(), 1);
  await shot(page, "ST-13-connect-search");
  await closePage(page, "ST-13");
});

test("ST-14 [FR-9][S7] a member requests a coffee chat and the other member sees it", async () => {
  const page = await newPage(browser);
  await signInToDashboard(page, users.a);
  await page.goto(url("/coffee.html"));
  await page.locator(`#coffee-member option[value='${users.b.id}']`).waitFor({ state: "attached", timeout: 15000 });
  await page.selectOption("#coffee-member", users.b.id);
  const nextWeek = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  await page.fill("#coffee-date", nextWeek);
  await page.fill("#coffee-time", "10:30");
  await page.fill("#coffee-message", "Coffee to talk about hiring?");
  await page.click("#coffee-submit");
  await page.waitForFunction(() => !/Saving/.test(document.querySelector("#coffee-result").textContent));
  await shot(page, "ST-14a-coffee-sent");
  const { data } = await serviceClient().from("ceoxb_coffee_requests").select("status").eq("requester_id", users.a.id);
  assert.deepEqual(data, [{ status: "sent" }]);
  await closePage(page, "ST-14");

  const other = await newPage(browser);
  await signInToDashboard(other, users.b);
  await other.goto(url("/coffee.html"));
  await other.locator("#coffee-requests-list", { hasText: "hiring" }).waitFor({ timeout: 15000 });
  await shot(other, "ST-14b-coffee-received");
  await closePage(other, "ST-14b");
});

test("ST-15 [FR-13][S8] a member adds a personal event to the calendar", async () => {
  const page = await newPage(browser);
  await signInToDashboard(page, users.a);
  await page.goto(url("/calendar.html"));
  await page.fill("#event-title", "Board prep");
  await page.fill("#event-time", "16:00");
  await page.click("#calendar-event-form button[type=submit]");
  await page.waitForFunction(() => /added/i.test(document.querySelector("#calendar-event-status").textContent), null, { timeout: 15000 });
  await shot(page, "ST-15-calendar-event");
  await closePage(page, "ST-15");
});

test("ST-16 [FR-6][S10] a member posts a discussion that other members can see", async () => {
  const page = await newPage(browser);
  await signInToDashboard(page, users.a);
  await page.goto(url("/discuss.html"));
  await page.fill("#discussion-title", `E2E question ${RUN_ID}`);
  await page.selectOption("#discussion-topic", { label: "Leadership" });
  await page.fill("#discussion-message", "How do you run your weekly leadership meeting?");
  await page.click("#discussion-form button[type=submit]");
  await page.waitForFunction(() => /posted/i.test(document.querySelector("#discussion-result").textContent), null, { timeout: 15000 });
  await closePage(page, "ST-16");

  const other = await newPage(browser);
  await signInToDashboard(other, users.b);
  await other.goto(url("/discuss.html"));
  await other.locator("#discussion-list", { hasText: `E2E question ${RUN_ID}` }).waitFor({ timeout: 15000 });
  await shot(other, "ST-16-discussion-visible", realPeople(other));
  await closePage(other, "ST-16b");
});

test("ST-17 [FR-6][FR-7][S15] cohort members see their cohort and chat with it", async () => {
  const page = await newPage(browser);
  await signInToDashboard(page, users.a);
  await page.goto(url("/cohorts.html"));
  await page.locator("#cohort-current", { hasText: cohortName }).waitFor({ timeout: 15000 });
  await page.fill("#cohort-message", "Hello cohort from the tests");
  await page.click("#cohort-message-form button[type=submit]");
  await page.locator("#cohort-messages", { hasText: "Hello cohort from the tests" }).waitFor({ timeout: 15000 });
  await shot(page, "ST-17-cohort-chat");
  await closePage(page, "ST-17");
});
