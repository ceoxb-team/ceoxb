// Non-functional tests: speed (pages load in under 3 seconds), WCAG AA
// colour contrast, phone-sized screens and clear error messages.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { createTestUser, cleanupTestData } from "../lib/supa.mjs";
import { RUN_ID, RESULTS_DIR } from "../lib/env.mjs";
import { ensureServer, launch, newPage, closePage, shot, realPeople, url, signIn, signInToDashboard } from "../lib/browser.mjs";

const require = createRequire(import.meta.url);
const axeSource = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const PRODUCTION_URL = (process.env.PRODUCTION_URL || "https://ceoxb.pages.dev").replace(/\/+$/, "");
const publicPages = ["/index.html", "/onboarding_files/signin.html", "/onboarding_files/create-account.html"];
const memberPages = ["/dashboard.html", "/profile.html", "/connect.html", "/coffee.html", "/calendar.html",
  "/discuss.html", "/learn.html", "/messages.html", "/cohorts.html"];
const metrics = { performance: [], contrast: [], mobile: [] };

let stopServer, browser, member, admin;

before(async () => {
  stopServer = await ensureServer();
  browser = await launch();
  member = await createTestUser("nf-member", "member", `E2E Quinn ${RUN_ID}`);
  admin = await createTestUser("nf-admin", "admin", `E2E Admin ${RUN_ID}`);
});

after(async () => {
  fs.writeFileSync(path.join(RESULTS_DIR, "tmp", "nonfunctional-metrics.json"), JSON.stringify(metrics, null, 2));
  await browser?.close();
  stopServer?.();
  await cleanupTestData();
});

// Time until the page has loaded and finished fetching its data
async function measure(page, address) {
  const start = Date.now();
  await page.goto(address, { waitUntil: "load" });
  const load = await page.evaluate(() => performance.getEntriesByType("navigation")[0].loadEventEnd);
  await page.waitForLoadState("networkidle").catch(() => {});
  const ready = Math.max(load, Date.now() - start - 500); // networkidle waits 500 ms of quiet
  return { load: Math.round(load), ready: Math.round(ready) };
}

test("NF-01 [NFR-Performance] public pages on the live site load in under 3 seconds", async () => {
  const page = await newPage(browser);
  await page.goto(PRODUCTION_URL + "/index.html"); // warm up DNS/TLS like a returning visitor
  for (const p of publicPages) {
    const result = await measure(page, PRODUCTION_URL + p);
    metrics.performance.push({ page: p, signedIn: false, ...result });
    assert.ok(result.ready < 3000, `${p} took ${result.ready} ms`);
  }
  await closePage(page, "NF-01");
});

test("NF-02 [NFR-Performance] member pages on the live site load with their data in under 3 seconds", async () => {
  const page = await newPage(browser);
  await signIn(page, member, PRODUCTION_URL);
  await page.waitForURL(/dashboard/, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForLoadState("networkidle");
  for (const p of memberPages) {
    const result = await measure(page, PRODUCTION_URL + p);
    metrics.performance.push({ page: p, signedIn: true, ...result });
    assert.ok(result.ready < 3000, `${p} took ${result.ready} ms`);
  }
  await closePage(page, "NF-02");
});

async function contrastViolations(page) {
  await page.addScriptTag({ content: axeSource });
  const result = await page.evaluate(async () =>
    window.axe.run(document, { runOnly: { type: "rule", values: ["color-contrast"] } }));
  return result.violations.flatMap((v) => v.nodes.map((n) => ({
    target: n.target.join(" "), summary: n.failureSummary.split("\n").slice(1).join(" ").trim(),
  })));
}

test("NF-03 [NFR-Accessibility] text meets WCAG AA colour contrast (4.5:1) on every main page, light and dark mode", async () => {
  const failures = [];
  for (const theme of ["light", "dark"]) {
    const page = await newPage(browser);
    await page.addInitScript((t) => localStorage.setItem("ceoxb-theme", t), theme);
    for (const p of publicPages) {
      await page.goto(url(p));
      await page.waitForLoadState("networkidle");
      const found = await contrastViolations(page);
      metrics.contrast.push({ page: p, theme, violations: found.length, examples: found.slice(0, 3) });
      if (found.length) failures.push(`${theme} ${p}: ${found.length} (${found[0].target})`);
    }
    await signInToDashboard(page, admin);
    for (const p of [...memberPages, "/admin.html"]) {
      await page.goto(url(p));
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(500);
      const found = await contrastViolations(page);
      metrics.contrast.push({ page: p, theme, violations: found.length, examples: found.slice(0, 3) });
      if (found.length) failures.push(`${theme} ${p}: ${found.length} (${found[0].target})`);
    }
    await shot(page, `NF-03-${theme}-mode`, realPeople(page));
    await closePage(page, `NF-03-${theme}`);
  }
  assert.ok(failures.length === 0, "contrast problems: " + failures.join("; "));
});

test("NF-04 [NFR-Mobile] every main page fits a phone screen (no sideways scrolling)", async () => {
  const page = await newPage(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const overflowing = [];
  const check = async (p) => {
    await page.goto(url(p));
    await page.waitForLoadState("networkidle");
    const sizes = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: window.innerWidth }));
    metrics.mobile.push({ page: p, ...sizes });
    if (sizes.scroll > sizes.width + 1) overflowing.push(`${p}: ${sizes.scroll}px wide on a ${sizes.width}px screen`);
  };
  for (const p of publicPages) await check(p);
  await signInToDashboard(page, member);
  for (const p of memberPages) await check(p);
  await page.goto(url("/messages.html"));
  await shot(page, "NF-04-phone-messages");
  await page.goto(url("/dashboard.html"));
  await shot(page, "NF-04-phone-dashboard");
  await closePage(page, "NF-04");
  assert.deepEqual(overflowing, []);
});

test("NF-05 [NFR-Errors][S3] a wrong password shows a clear error message", async () => {
  const page = await newPage(browser);
  await signIn(page, { email: member.email, password: "wrong-password-123" });
  await page.waitForFunction(() => {
    const text = (document.querySelector("#auth-message")?.textContent || "").trim();
    return text.length > 0 && !/signing in/i.test(text);
  }, null, { timeout: 15000 });
  const message = await page.textContent("#auth-message");
  assert.match(message, /invalid|incorrect|wrong/i);
  assert.doesNotMatch(page.url(), /dashboard/);
  await shot(page, "NF-05-wrong-password");
  await closePage(page, "NF-05");
});
