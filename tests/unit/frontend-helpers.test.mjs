// Unit tests for small helpers in the website's JavaScript files.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { extractFunction, loadScript, readSource } from "../lib/source.mjs";

function loadSupabaseJs(storageResult) {
  const calls = [];
  const fakeLibrary = {
    createClient: () => ({
      storage: {
        from: (bucket) => ({
          createSignedUrls: async (paths, seconds) => {
            calls.push({ bucket, paths, seconds });
            return storageResult(paths);
          },
        }),
      },
    }),
  };
  const context = loadScript("supabase.js", { supabase: fakeLibrary });
  return { context, calls };
}

test("UT-01 [FR-4] getAvatarPath keeps a stored file path as is", () => {
  const { context } = loadSupabaseJs(() => ({ data: [] }));
  assert.equal(context.getAvatarPath("abc-123/avatar.jpg"), "abc-123/avatar.jpg");
});

test("UT-02 [FR-4] getAvatarPath converts an old public URL to a private path", () => {
  const { context } = loadSupabaseJs(() => ({ data: [] }));
  const old = "https://x.supabase.co/storage/v1/object/public/avatars/abc-123/avatar.png?v=17";
  assert.equal(context.getAvatarPath(old), "abc-123/avatar.png");
});

test("UT-03 [FR-4] getAvatarPath decodes spaces and rejects broken values", () => {
  const { context } = loadSupabaseJs(() => ({ data: [] }));
  assert.equal(context.getAvatarPath("abc/my%20photo.jpg"), "abc/my photo.jpg");
  assert.equal(context.getAvatarPath("abc/%E0%A4%A.jpg"), "");
  assert.equal(context.getAvatarPath(""), "");
  assert.equal(context.getAvatarPath(null), "");
});

test("UT-04 [FR-4] getAvatarUrls returns signed URLs in the same order, blank for missing pictures", async () => {
  const { context, calls } = loadSupabaseJs((paths) => ({
    data: paths.map((p) => ({ path: p, signedUrl: `https://signed/${p}` })),
    error: null,
  }));
  const urls = await context.getAvatarUrls(["a/avatar.jpg", "", "b/avatar.jpg"]);
  assert.deepEqual([...urls], ["https://signed/a/avatar.jpg", "", "https://signed/b/avatar.jpg"]);
  assert.equal(calls.length, 1, "one batched request");
  assert.equal(calls[0].bucket, "avatars");
  assert.equal(calls[0].seconds, 3600, "links expire after one hour");
});

test("UT-05 [FR-4] getAvatarUrls makes no request when nobody has a picture, and fails safe on errors", async () => {
  const none = loadSupabaseJs(() => ({ data: [] }));
  assert.deepEqual([...(await none.context.getAvatarUrls(["", null]))], ["", ""]);
  assert.equal(none.calls.length, 0);

  const failing = loadSupabaseJs(() => ({ data: null, error: { message: "denied" } }));
  assert.deepEqual([...(await failing.context.getAvatarUrls(["a/avatar.jpg"]))], [""]);
});

test("UT-06 [NFR-Security] page guard recognises member pages with and without .html", () => {
  const source = readSource("script.js");
  const line = source.match(/const pageName = .*;/)[0];
  const list = source.match(/const memberPages = \[[\s\S]*?\];/)[0];
  const nameFor = (pathname) => vm.runInNewContext(
    `${line} ${list} ({ pageName, guarded: memberPages.includes(pageName) })`,
    { window: { location: { pathname } } });

  assert.deepEqual({ ...nameFor("/dashboard.html") }, { pageName: "dashboard", guarded: true });
  assert.deepEqual({ ...nameFor("/dashboard") }, { pageName: "dashboard", guarded: true });
  assert.equal(nameFor("/messages").guarded, true);
  assert.equal(nameFor("/admin.html").guarded, true);
  assert.equal(nameFor("/index.html").guarded, false);
  assert.equal(nameFor("/").guarded, false);
});

test("UT-07 [FR-11] admin page only links applicants' http(s) addresses", () => {
  const safeUrl = extractFunction("admin.js", "safeUrl");
  assert.equal(safeUrl("https://linkedin.com/in/a"), "https://linkedin.com/in/a");
  assert.equal(safeUrl("http://example.com"), "http://example.com/");
  assert.equal(safeUrl("javascript:alert(1)"), "");
  assert.equal(safeUrl("data:text/html,hi"), "");
  assert.equal(safeUrl("not a url"), "");
});

test("UT-08 [FR-14] resources only accept secure https links (admin form and Learn page)", () => {
  for (const file of ["admin-tools.js", "resources.js"]) {
    const safeUrl = extractFunction(file, "safeUrl");
    assert.equal(safeUrl("https://hbr.org/x"), "https://hbr.org/x", file);
    assert.equal(safeUrl("http://hbr.org/x"), "", file);
    assert.equal(safeUrl("javascript:alert(1)"), "", file);
  }
});

test("UT-09 [FR-11] admin errors show database messages written for people, hide the rest", () => {
  const errorText = extractFunction("admin-tools.js", "errorText");
  assert.equal(errorText({ code: "42501", message: "CEO XB needs at least one admin." }),
    "CEO XB needs at least one admin.");
  assert.equal(errorText({ code: "42501", message: "permission denied for table user_roles" }),
    "Please try again.");
  assert.equal(errorText({ code: "23514", message: "violates check" }),
    "Check the fields: something is too long or not allowed.");
  assert.equal(errorText({ code: "22023", message: "Choose member, facilitator, admin or expert." }),
    "Choose member, facilitator, admin or expert.");
  assert.equal(errorText(null), "Please try again.");
});

test("UT-10 [FR-5] messages show the spam-limit message and hide other errors", () => {
  const friendlyError = extractFunction("messages.js", "friendlyError");
  assert.equal(friendlyError({ code: "RL003", message: "You're sending messages too quickly." }),
    "You're sending messages too quickly.");
  assert.equal(friendlyError({ code: "42501", message: "row-level security" }), "Please try again.");
});

test("UT-11 [FR-5] message times show only the time today and the date on other days", () => {
  const formatTime = extractFunction("messages.js", "formatTime");
  const today = formatTime(new Date().toISOString());
  const older = formatTime("2026-01-15T15:30:00Z");
  assert.ok(!today.includes(","), today);
  assert.ok(older.includes(","), older);
});

test("UT-12 [FR-11] member list shows 'Never' for members who never signed in", () => {
  const formatDate = extractFunction("admin-tools.js", "formatDate");
  assert.equal(formatDate(null), "Never");
  assert.match(formatDate("2026-12-01T10:00:00Z"), /2026/);
});
