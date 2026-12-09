// Browser helpers for the system tests: starts the local site, opens
// Microsoft Edge or Chrome (headless), signs in through the real pages,
// saves screenshots and collects JavaScript coverage.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";
import { BASE_URL, ROOT_DIR, RESULTS_DIR, TMP_DIR, TESTS_DIR } from "./env.mjs";

export const SCREENSHOT_DIR = path.join(RESULTS_DIR, "screenshots");
const COVERAGE_DIR = path.join(TMP_DIR, "coverage");

function findBrowser() {
  const candidates = [
    process.env.BROWSER_PATH,
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
  ].filter(Boolean);
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) throw new Error("No Chromium browser found. Set BROWSER_PATH in tests/.env");
  return found;
}

async function isUp(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
    return response.ok;
  } catch {
    return false;
  }
}

// Starts `serve` on port 3000 when testing the local copy of the site
export async function ensureServer() {
  if (!/localhost|127\.0\.0\.1/.test(BASE_URL) || await isUp(BASE_URL + "/index.html")) {
    return () => {};
  }
  const port = new URL(BASE_URL).port || "3000";
  const server = spawn(process.execPath,
    [path.join(TESTS_DIR, "node_modules/serve/build/main.js"), "-l", port, ROOT_DIR],
    { stdio: "ignore" });
  for (let i = 0; i < 40 && !(await isUp(BASE_URL + "/index.html")); i++) {
    await new Promise((r) => setTimeout(r, 250));
  }
  return () => server.kill();
}

export async function launch() {
  return chromium.launch({ executablePath: findBrowser(), headless: true });
}

// A page that records which of our JavaScript ran (for code coverage)
export async function newPage(browser, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, ...options });
  // Skip the first-visit guided tour (it covers the navigation)
  await context.addInitScript(() => localStorage.setItem("ceoxb-guided-tour-v3", "done"));
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  await page.coverage.startJSCoverage({ resetOnNavigation: false, reportAnonymousScripts: false });
  page.on("pageerror", (error) => { (page.errors ||= []).push(error.message); });
  return page;
}

export async function closePage(page, label) {
  try {
    const entries = await page.coverage.stopJSCoverage();
    const ours = entries.filter((e) => e.url.startsWith(BASE_URL) && e.url.endsWith(".js"));
    if (ours.length) {
      fs.mkdirSync(COVERAGE_DIR, { recursive: true });
      fs.writeFileSync(path.join(COVERAGE_DIR, `${label}-${Date.now()}.json`), JSON.stringify(ours));
    }
  } finally {
    await page.context().close();
  }
}

// Saves the coverage collected so far (use before a page navigates away,
// because the browser drops coverage for scripts of a page it has left)
export async function saveCoverage(page, label) {
  const entries = await page.coverage.stopJSCoverage();
  const ours = entries.filter((e) => e.url.startsWith(BASE_URL) && e.url.endsWith(".js"));
  if (ours.length) {
    fs.mkdirSync(COVERAGE_DIR, { recursive: true });
    fs.writeFileSync(path.join(COVERAGE_DIR, `${label}-${Date.now()}.json`), JSON.stringify(ours));
  }
  await page.coverage.startJSCoverage({ resetOnNavigation: false, reportAnonymousScripts: false });
}

// Saves a screenshot. Anything matched by `hide` is covered with a solid
// box so real members' names and emails never end up in the repository.
export async function shot(page, name, hide = []) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, `${name}.png`), fullPage: false,
    mask: hide, maskColor: "#9aa5b1",
  });
}

// Admin page rows and cards that don't belong to test accounts
export function realPeople(page) {
  return [
    page.locator(".admin-application").filter({ hasNotText: /ceoxb.test|ceoxb.invites+e2e/ }),
    page.locator("#members-list tr").filter({ hasNotText: /ceoxb.test|MEMBER/ }),
    page.locator("#role-member, #attendance-member"),
    page.locator("#discussion-list > *").filter({ hasNotText: /E2E/ }),
  ];
}

export function url(pathname) {
  return BASE_URL + pathname;
}

// Signs in through the real sign-in pages (email, then password)
export async function signIn(page, user, base = "") {
  // Wait for each page's scripts before clicking, or the click can land
  // before the sign-in code is ready (seen on slower connections)
  await page.goto((base || url("")) + "/onboarding_files/signin.html");
  await page.waitForLoadState("networkidle");
  await page.fill("#email", user.email);
  await page.click("#continue");
  await page.waitForSelector("#password");
  await page.waitForLoadState("networkidle");
  await page.fill("#password", user.password);
  await page.click("#password-signin");
}

export async function signInToDashboard(page, user) {
  await signIn(page, user);
  await page.waitForURL(/dashboard/, { timeout: 20000 });
  await page.waitForLoadState("networkidle");
}
