// Builds results/REPORT.md and results/results.json from the JUnit files,
// coverage data and non-functional measurements of a run.
import fs from "node:fs";
import path from "node:path";
import { RESULTS_DIR, TMP_DIR, BASE_URL, RUN_ID } from "./env.mjs";
import { computeCoverage } from "./coverage.mjs";

const REQUIREMENTS = [
  ["FR-1", "Application", "Built"],
  ["FR-2", "Admin approval", "Built"],
  ["FR-3", "Secure login", "Built"],
  ["FR-4", "Profiles", "Built"],
  ["FR-5", "Direct messages", "Built"],
  ["FR-6", "Group chat (cohort chat, discussions)", "Built"],
  ["FR-7", "Group assignment", "Built"],
  ["FR-8", "Monthly KPI check-in", "Built"],
  ["FR-9", "Coffee chats", "Built"],
  ["FR-10", "Notifications", "Partly built (in-app unread badges; no emails yet)"],
  ["FR-11", "Admin dashboard", "Built"],
  ["FR-12", "Free trial, subscription, discount codes", "Not built"],
  ["FR-13", "Events", "Partly built (personal events, cohort meetings)"],
  ["FR-14", "Educational content", "Built"],
  ["FR-15", "AI check-in summary for facilitators", "Not built (the member AI assistant below is a different feature)"],
  ["FR-16", "AI coffee-chat matching", "Not built"],
  ["AI", "Assistant: monthly-update draft and coffee-chat agenda (added feature)", "Built"],
];

const SCREENS = [
  ["S1", "Home"], ["S2", "Application steps"], ["S3", "Sign in"], ["S4", "Dashboard"],
  ["S5", "Profile"], ["S6", "Connect (directory)"], ["S7", "Coffee chats"], ["S8", "Calendar"],
  ["S9", "Learn"], ["S10", "Discuss"], ["S11", "Email code / password"], ["S12", "Application review + thank-you"],
  ["S13", "Admin"], ["S14", "Set password"], ["S15", "Cohorts"], ["S16", "Messages"],
];

const NFRS = [
  ["NFR-Security", "Role-based access, invite-only, abuse limits"],
  ["NFR-Privacy", "Pending applicants and private data never shown to the wrong people"],
  ["NFR-Performance", "Main pages load in under 3 seconds"],
  ["NFR-Accessibility", "WCAG AA contrast (4.5:1)"],
  ["NFR-Mobile", "Works on phone-sized screens"],
  ["NFR-Errors", "Clear errors when something fails"],
];

// Which tests check each table's access rules
const TABLE_TESTS = {
  applications: "DB-01–08, SEC-03, SEC-04", user_roles: "DB-09–18, SEC-07",
  profiles: "DB-37–40, SEC-02, SEC-06, SEC-11", ceoxb_conversations: "DB-19, DB-22, DB-29",
  ceoxb_direct_messages: "DB-20–30, SEC-08, SEC-09", ceoxb_announcements: "DB-31–33",
  ceoxb_resources: "DB-33–36", ceoxb_cohorts: "DB-43", ceoxb_cohort_members: "DB-17, DB-43",
  ceoxb_cohort_messages: "DB-44", ceoxb_monthly_updates: "DB-45, SEC-11", ceoxb_coffee_requests: "DB-46",
  ceoxb_discussions: "ST-16 (functional)", ceoxb_personal_events: "ST-15 (functional)",
};

function decode(text) {
  return text.replace(/&#10;|&#xA;/gi, "\n").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

// Rachit's AI tests have plain names, so number and tag them here
function tagAiTest(name, index) {
  const tags = ["AI"];
  if (/monthly/i.test(name)) tags.push("FR-8");
  if (/coffee|chat/i.test(name)) tags.push("FR-9");
  if (/rejected|CORS|unsupported/i.test(name)) tags.push("NFR-Security");
  if (/exclude|consent|secret|only submitted/i.test(name)) tags.push("NFR-Privacy");
  if (/safe error|failure|recovers|preserves/i.test(name)) tags.push("NFR-Errors");
  return `AI-${String(index).padStart(2, "0")} ${tags.map((t) => `[${t}]`).join("")} ${name}`;
}

function parseJunit(file, autoNumber = false) {
  if (!fs.existsSync(file)) return [];
  const xml = fs.readFileSync(file, "utf8");
  const cases = [];
  const pattern = /<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g;
  let match;
  while ((match = pattern.exec(xml))) {
    const attrs = match[1];
    let name = decode((attrs.match(/name="([^"]*)"/) || [])[1] || "");
    if (autoNumber) name = tagAiTest(name, cases.length + 1);
    if (!/^(UT|DB|SEC|ST|NF|AI)-\d+/.test(name)) continue;
    const body = match[3] || "";
    const failure = body.match(/<failure\b[^>]*message="([^"]*)"/);
    const skipped = body.match(/<skipped\b[^>]*message="([^"]*)"/) || (/<skipped/.test(body) ? [null, ""] : null);
    cases.push({
      id: name.match(/^[A-Z]+-\d+[a-z]?/)[0],
      name: name.replace(/^[A-Z]+-\d+[a-z]?\s*/, ""),
      tags: [...name.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]),
      seconds: Number((attrs.match(/time="([^"]*)"/) || [])[1] || 0),
      result: failure ? "FAIL" : skipped ? "SKIP" : "PASS",
      detail: failure ? decode(failure[1]).split("\n").map((l) => l.trim())
        .filter((l) => l && !/^[+\d'"]/.test(l)).join("; ").split(/\+ actual/)[0].slice(0, 400) :skipped ? decode(skipped[1] || "") : "",
    });
  }
  return cases;
}

function plain(name) {
  return name.replace(/\[[^\]]+\]\s*/g, "");
}

function tableRow(cells) {
  return "| " + cells.map((c) => String(c).replace(/\|/g, "\\|").replace(/\n/g, " ")).join(" | ") + " |";
}

function liveTables() {
  const file = path.join(TMP_DIR, "tables.json");
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
}

export function buildReport({ suites, suiteNames, startedAt, withCaptcha }) {
  const bySuite = {};
  for (const suite of suites) bySuite[suite] = parseJunit(path.join(TMP_DIR, suite + ".xml"), suite === "ai");
  const all = Object.values(bySuite).flat();
  const count = (list, r) => list.filter((c) => c.result === r).length;
  const summary = { passed: count(all, "PASS"), failed: count(all, "FAIL"), skipped: count(all, "SKIP") };

  const metricsFile = path.join(TMP_DIR, "nonfunctional-metrics.json");
  const metrics = fs.existsSync(metricsFile) ? JSON.parse(fs.readFileSync(metricsFile, "utf8")) : null;
  const coverage = suites.includes("system") ? computeCoverage() : null;

  const out = [];
  out.push("# CEO XB test results", "");
  out.push(`- **Run:** ${RUN_ID}, ${startedAt.toISOString().replace("T", " ").slice(0, 16)} UTC`);
  out.push(`- **Site tested:** ${BASE_URL} (performance measured on https://ceoxb.pages.dev)`);
  out.push(`- **Backend:** live Supabase project; every test account and record is temporary and deleted afterwards`);
  out.push(`- **Captcha submission test (ST-04):** ${withCaptcha ? "run with Google's test keys" : "skipped (run with --captcha)"}`, "");

  out.push("## Summary", "", tableRow(["Suite", "Tests", "Passed", "Failed", "Skipped"]), tableRow(["---", "---:", "---:", "---:", "---:"]));
  for (const suite of suites) {
    const list = bySuite[suite];
    out.push(tableRow([suiteNames[suite], list.length, count(list, "PASS"), count(list, "FAIL"), count(list, "SKIP")]));
  }
  out.push(tableRow(["**Total**", `**${all.length}**`, `**${summary.passed}**`, `**${summary.failed}**`, `**${summary.skipped}**`]), "");

  const failures = all.filter((c) => c.result === "FAIL");
  if (failures.length) {
    out.push("## Failed tests", "");
    for (const f of failures) out.push(`- **${f.id}** ${plain(f.name)}: ${f.detail}`);
    out.push("");
  }

  out.push("## Requirement coverage", "", tableRow(["Requirement", "Status", "Tests", "Result"]), tableRow(["---", "---", "---", "---"]));
  for (const [id, name, status] of [...REQUIREMENTS, ...NFRS.map(([i, n]) => [i, n, "Built"])]) {
    const tests = all.filter((c) => c.tags.includes(id));
    const result = !tests.length ? (status.startsWith("Not built") ? "Test specification only" : "Not covered")
      : tests.some((t) => t.result === "FAIL") ? `${count(tests, "FAIL")} failing` : "All pass";
    out.push(tableRow([`${id} ${name}`, status, tests.map((t) => t.id).join(", ") || "-", result]));
  }
  const built = REQUIREMENTS.filter((r) => !r[2].startsWith("Not built"));
  const coveredBuilt = built.filter((r) => all.some((c) => c.tags.includes(r[0])));
  out.push("", `Built or partly built requirements covered by at least one test: **${coveredBuilt.length} of ${built.length}**.`, "");

  out.push("## Screen (GUI) coverage", "", tableRow(["Screen", "Tests"]), tableRow(["---", "---"]));
  for (const [id, name] of SCREENS) {
    const tests = all.filter((c) => c.tags.includes(id)).map((t) => t.id);
    out.push(tableRow([`${id} ${name}`, tests.join(", ") || "Not covered"]));
  }
  const screensCovered = SCREENS.filter(([id]) => all.some((c) => c.tags.includes(id))).length;
  out.push("", `Screens opened and used by system tests: **${screensCovered} of ${SCREENS.length}**.`, "");

  const tables = liveTables();
  out.push("## Database access-rule coverage", "", tableRow(["Table", "Row Level Security", "Tests"]), tableRow(["---", "---", "---"]));
  const tableList = tables || Object.keys(TABLE_TESTS).map((t) => ({ table: t, rls: null }));
  for (const t of tableList) {
    out.push(tableRow([t.table, t.rls === null ? "-" : t.rls ? "On" : "**Off**", TABLE_TESTS[t.table] || "RLS on; not separately tested"]));
  }
  out.push(tableRow(["storage: avatars bucket", "Private", "DB-41, DB-42, SEC-10"]), "");
  if (tables) {
    const tested = tables.filter((t) => TABLE_TESTS[t.table] && !/functional/.test(TABLE_TESTS[t.table])).length;
    out.push(`Tables with RLS on: **${tables.filter((t) => t.rls).length} of ${tables.length}**. Tables whose access rules are tested directly: **${tested} of ${tables.length}**.`, "");
  }

  if (coverage) {
    out.push("## Code coverage (front-end JavaScript, from the system tests)", "",
      "Measured by the browser (V8) while the system tests ran. A line counts as covered if any code on it ran.", "",
      tableRow(["File", "Code lines", "Covered", "Coverage"]), tableRow(["---", "---:", "---:", "---:"]));
    for (const r of coverage.rows) out.push(tableRow([r.file, r.lines, r.covered, r.loaded ? r.percent + "%" : "0% (not loaded)"]));
    out.push(tableRow(["**Total**", `**${coverage.total.lines}**`, `**${coverage.total.covered}**`, `**${coverage.total.percent}%**`]), "",
      "Notes: the three Edge Functions (server code) are covered by unit tests UT-13 to UT-37 instead, and the AI assistant (`ai-assistant.js` and its Edge Function) by AI-01 to AI-36, which use a stand-in for Gemini so no real AI calls are made. " +
      "For `set-password.js`, the browser cannot measure the save step because the page changes right after it; ST-06 verifies that step works. " +
      "Lower numbers mostly come from paths the tests don't use, such as the email-code sign-in, LinkedIn import, the guided tour and achievement badges.", "");
  }

  if (metrics) {
    out.push("## Performance (live site)", "", tableRow(["Page", "Signed in", "Page load (ms)", "Ready with data (ms)", "Under 3 s"]), tableRow(["---", "---", "---:", "---:", "---"]));
    for (const p of metrics.performance) out.push(tableRow([p.page, p.signedIn ? "Yes" : "No", p.load, p.ready, p.ready < 3000 ? "Yes" : "**No**"]));
    out.push("", "## Accessibility: colour contrast (WCAG AA)", "");
    const problems = metrics.contrast.filter((c) => c.violations);
    out.push(`Pages checked: ${metrics.contrast.length} (light and dark mode). Pages with contrast problems: **${problems.length}**.`, "");
    if (problems.length) {
      out.push(tableRow(["Page", "Mode", "Elements", "Example"]), tableRow(["---", "---", "---:", "---"]));
      for (const p of problems) out.push(tableRow([p.page, p.theme, p.violations, `${p.examples[0].target}: ${p.examples[0].summary}`]));
      out.push("");
    }
    out.push("## Phone screens (390 × 844)", "", tableRow(["Page", "Page width (px)", "Fits"]), tableRow(["---", "---:", "---"]));
    for (const m of metrics.mobile) out.push(tableRow([m.page, m.scroll, m.scroll <= m.width + 1 ? "Yes" : "**No**"]));
    out.push("");
  }

  out.push("## All tests", "");
  for (const suite of suites) {
    out.push(`### ${suiteNames[suite]}`, "", tableRow(["ID", "What it checks", "Covers", "Result", "Time (s)"]), tableRow(["---", "---", "---", "---", "---:"]));
    for (const c of bySuite[suite]) out.push(tableRow([c.id, plain(c.name), c.tags.join(" "), c.result === "SKIP" ? `SKIP (${c.detail})` : c.result, c.seconds.toFixed(2)]));
    out.push("");
  }

  const shotsDir = path.join(RESULTS_DIR, "screenshots");
  if (fs.existsSync(shotsDir)) {
    out.push("## Screenshots", "", "Saved by the system tests in `results/screenshots/`:", "");
    for (const f of fs.readdirSync(shotsDir).sort()) out.push(`- [${f}](screenshots/${f})`);
    out.push("");
  }

  fs.writeFileSync(path.join(RESULTS_DIR, "REPORT.md"), out.join("\n"));
  fs.writeFileSync(path.join(RESULTS_DIR, "results.json"), JSON.stringify({ run: RUN_ID, startedAt, site: BASE_URL, summary, suites: bySuite, coverage, metrics }, null, 2));
  return summary;
}
