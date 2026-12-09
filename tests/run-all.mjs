// Runs the CEO XB test suites and writes the results report.
//   node run-all.mjs                 all suites
//   node run-all.mjs unit db         only some suites
//   node run-all.mjs --captcha       also run ST-04 (real captcha submission)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { TESTS_DIR, RESULTS_DIR, TMP_DIR, BASE_URL, RUN_ID } from "./lib/env.mjs";
import { ensureServer } from "./lib/browser.mjs";
import { cleanupTestData } from "./lib/supa.mjs";
import { buildReport } from "./lib/report.mjs";

const SUITES = {
  unit: "Unit tests",
  db: "Database tests",
  security: "Security tests",
  system: "System tests",
  nonfunctional: "Non-functional tests",
  ai: "AI feature tests",
};

// Rachit's AI assistant tests live next to this folder's suites, not inside one
const SUITE_FILES = { ai: [path.join(TESTS_DIR, "ai-assistant.test.mjs")] };

const args = process.argv.slice(2);
const withCaptcha = args.includes("--captcha");
const chosen = args.filter((a) => SUITES[a]);
const suites = chosen.length ? chosen : Object.keys(SUITES);

fs.rmSync(TMP_DIR, { recursive: true, force: true });
fs.mkdirSync(TMP_DIR, { recursive: true });
if (suites.includes("system") || suites.includes("nonfunctional")) {
  fs.rmSync(path.join(RESULTS_DIR, "screenshots"), { recursive: true, force: true });
}

console.log(`CEO XB tests · run ${RUN_ID} · site ${BASE_URL}\n`);
const stopServer = await ensureServer();
let captchaOn = false;
const startedAt = new Date();

try {
  for (const suite of suites) {
    const dir = path.join(TESTS_DIR, suite);
    const files = SUITE_FILES[suite] ||
      fs.readdirSync(dir).filter((f) => f.endsWith(".test.mjs")).sort().map((f) => path.join(dir, f));

    const env = { ...process.env };
    if (suite === "system" && withCaptcha) {
      const { captchaTestMode } = await import("./tools/captcha-mode.mjs");
      console.log("Switching the captcha to Google's test keys for ST-04...");
      await captchaTestMode(true);
      captchaOn = true;
      env.CAPTCHA_TEST_MODE = "1";
    }

    console.log(`\n=== ${SUITES[suite]} ===`);
    spawnSync(process.execPath, [
      "--test", "--test-concurrency=1", "--test-timeout=300000",
      "--test-reporter=spec", "--test-reporter-destination=stdout",
      "--test-reporter=junit", `--test-reporter-destination=${path.join(TMP_DIR, suite + ".xml")}`,
      ...files,
    ], { stdio: "inherit", env, cwd: TESTS_DIR });

    if (captchaOn) {
      const { captchaTestMode } = await import("./tools/captcha-mode.mjs");
      await captchaTestMode(false);
      captchaOn = false;
      console.log("Real captcha secret restored and verified.");
    }
  }
} finally {
  if (captchaOn) {
    const { captchaTestMode } = await import("./tools/captcha-mode.mjs");
    await captchaTestMode(false);
  }
  stopServer();
  if (suites.some((s) => s !== "unit" && s !== "ai")) {
    const removed = await cleanupTestData().catch((e) => ({ error: e.message }));
    console.log("\nCleanup:", JSON.stringify(removed));
  }
}

const summary = buildReport({ suites, suiteNames: SUITES, startedAt, withCaptcha });
console.log(`\n${summary.passed} passed, ${summary.failed} failed, ${summary.skipped} skipped`);
console.log(`Report: ${path.join(RESULTS_DIR, "REPORT.md")}`);
process.exitCode = summary.failed ? 1 : 0;
