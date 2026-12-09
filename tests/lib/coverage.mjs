// Turns the browser's V8 coverage data into line coverage per JS file.
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR, TMP_DIR, BASE_URL } from "./env.mjs";

// Every front-end script in the site (the code the browser runs)
function siteScripts() {
  const files = [];
  for (const dir of ["", "onboarding_files"]) {
    for (const name of fs.readdirSync(path.join(ROOT_DIR, dir))) {
      if (name.endsWith(".js")) files.push(path.posix.join(dir, name));
    }
  }
  return files.sort();
}

// Marks which characters ran: inner (more specific) ranges override outer ones
function executedCharacters(entry) {
  const counts = new Int32Array(entry.source.length).fill(1);
  const ranges = entry.functions.flatMap((f) => f.ranges)
    .sort((a, b) => (b.endOffset - b.startOffset) - (a.endOffset - a.startOffset));
  for (const range of ranges) counts.fill(range.count > 0 ? 1 : 0, range.startOffset, range.endOffset);
  return counts;
}

function codeLines(source) {
  const lines = [];
  let offset = 0;
  let inComment = false;
  for (const text of source.split("\n")) {
    const trimmed = text.trim();
    let isCode = trimmed !== "" && !trimmed.startsWith("//");
    if (inComment || trimmed.startsWith("/*")) {
      isCode = false;
      inComment = !trimmed.includes("*/");
    }
    if (/^[})\];,]*$/.test(trimmed)) isCode = false; // closing brackets only
    lines.push({ start: offset, end: offset + text.length, text, isCode });
    offset += text.length + 1;
  }
  return lines;
}

export function computeCoverage() {
  const dir = path.join(TMP_DIR, "coverage");
  const executed = {};
  if (fs.existsSync(dir)) {
    for (const file of fs.readdirSync(dir)) {
      for (const entry of JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"))) {
        const name = decodeURIComponent(new URL(entry.url).pathname.replace(/^\//, ""));
        const chars = executedCharacters(entry);
        if (!executed[name] || executed[name].source !== entry.source) {
          executed[name] = { source: entry.source, chars };
        } else {
          for (let i = 0; i < chars.length; i++) executed[name].chars[i] |= chars[i];
        }
      }
    }
  }

  const rows = siteScripts().map((file) => {
    const onDisk = fs.readFileSync(path.join(ROOT_DIR, file), "utf8");
    const run = executed[file];
    const same = run && run.source.replace(/\r\n/g, "\n") === onDisk.replace(/\r\n/g, "\n");
    // Offsets refer to the exact text the browser received
    const source = (same ? run.source : onDisk).replace(/\r/g, " ");
    const lines = codeLines(source).filter((l) => l.isCode);
    let covered = 0;
    if (same) {
      for (const line of lines) {
        for (let i = line.start; i < line.end; i++) {
          if (!/\s/.test(source[i]) && run.chars[i]) { covered++; break; }
        }
      }
    }
    return { file, lines: lines.length, covered, percent: lines.length ? Math.round((covered / lines.length) * 1000) / 10 : 0, loaded: Boolean(run) };
  });

  const total = rows.reduce((t, r) => ({ lines: t.lines + r.lines, covered: t.covered + r.covered }), { lines: 0, covered: 0 });
  return { rows, total: { ...total, percent: Math.round((total.covered / total.lines) * 1000) / 10 } };
}
