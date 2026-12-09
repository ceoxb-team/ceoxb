// Runs every db/*.test.sql file against the Supabase database inside a
// transaction that is rolled back, then reports each check as a test.
// Needs SUPABASE_ACCESS_TOKEN (a personal access token) in tests/.env.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PROJECT_REF, TMP_DIR, windowsUserVariable } from "../lib/env.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const helpers = fs.readFileSync(path.join(here, "_helpers.sql"), "utf8");
const files = fs.readdirSync(here).filter((f) => f.endsWith(".test.sql")).sort();
const token = windowsUserVariable("SUPABASE_ACCESS_TOKEN");

async function runSql(sql) {
  const response = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: sql }),
  });
  const body = await response.json();
  if (!response.ok || !Array.isArray(body)) {
    throw new Error(body.message || JSON.stringify(body));
  }
  return body;
}

for (const file of files) {
  test(file, { skip: token ? false : "SUPABASE_ACCESS_TOKEN is not set" }, async (t) => {
    const sql = "begin;\n" + helpers + "\n" +
      fs.readFileSync(path.join(here, file), "utf8") +
      "\nselect name, ok, detail from results order by n;\nrollback;";
    const rows = await runSql(sql);
    assert.ok(rows.length > 0, "the file recorded no checks");
    for (const row of rows) {
      await t.test(row.name, () => {
        assert.equal(row.ok, true, row.detail || "check failed");
      });
    }
  });
}

// Save the live list of tables (and whether RLS is on) for the coverage report
after(async () => {
  if (!token) return;
  const rows = await runSql("select tablename as table, rowsecurity as rls from pg_tables where schemaname = 'public' order by 1");
  fs.mkdirSync(TMP_DIR, { recursive: true });
  fs.writeFileSync(path.join(TMP_DIR, "tables.json"), JSON.stringify(rows));
});
