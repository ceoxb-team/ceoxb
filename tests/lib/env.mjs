// Loads tests/.env and shared settings for every test suite.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const TESTS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const ROOT_DIR = path.resolve(TESTS_DIR, "..");
export const RESULTS_DIR = path.join(TESTS_DIR, "results");
export const TMP_DIR = path.join(RESULTS_DIR, "tmp");

const envFile = path.join(TESTS_DIR, ".env");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]] && match[2] !== "") {
      process.env[match[1]] = match[2];
    }
  }
}

// On Windows, user variables set with setx aren't always visible to an
// already-open terminal, so read them from the registry as a fallback
export function windowsUserVariable(name) {
  if (process.env[name]) return process.env[name];
  if (process.platform !== "win32") return "";
  try {
    return execFileSync("powershell", ["-NoProfile", "-Command",
      `[Environment]::GetEnvironmentVariable("${name}","User")`],
    { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
}

// The publishable key is public and lives in the site's own supabase.js,
// so the tests always use the same key as the website
const supabaseJs = fs.readFileSync(path.join(ROOT_DIR, "supabase.js"), "utf8");

export const SUPABASE_URL = process.env.SUPABASE_URL ||
  supabaseJs.match(/SUPABASE_URL = '([^']+)'/)[1];
export const ANON_KEY = supabaseJs.match(/SUPABASE_ANON_KEY = '([^']+)'/)[1];
export const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
export const PROJECT_REF = new URL(SUPABASE_URL).hostname.split(".")[0];
export const BASE_URL = (process.env.BASE_URL || "http://localhost:3000").replace(/\/+$/, "");

// One id per run, used in every test account and record so cleanup can
// find exactly what this run created
export const RUN_ID = process.env.TEST_RUN_ID ||
  (process.env.TEST_RUN_ID = Date.now().toString(36));

export function requireServiceKey(t) {
  if (!SERVICE_KEY) {
    t.skip("SUPABASE_SERVICE_ROLE_KEY is not set in tests/.env");
    return false;
  }
  return true;
}
