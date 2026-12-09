// System tests for one-on-one messaging (FR-5): two members chatting in
// two separate browsers, with live delivery, delete and clear.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createTestUser, cleanupTestData } from "../lib/supa.mjs";
import { RUN_ID } from "../lib/env.mjs";
import { ensureServer, launch, newPage, closePage, shot, url, signInToDashboard } from "../lib/browser.mjs";

let stopServer, browser, a, b, pageA, pageB;

before(async () => {
  stopServer = await ensureServer();
  browser = await launch();
  a = await createTestUser("msg-a", "member", `E2E Morgan ${RUN_ID}`);
  b = await createTestUser("msg-b", "member", `E2E Riley ${RUN_ID}`);
  pageA = await newPage(browser);
  pageB = await newPage(browser);
  await signInToDashboard(pageA, a);
  await signInToDashboard(pageB, b);
});

after(async () => {
  if (pageA) await closePage(pageA, "messages-a");
  if (pageB) await closePage(pageB, "messages-b");
  await browser?.close();
  stopServer?.();
  await cleanupTestData();
});

test("ST-18 [FR-5][S16] a member opens a conversation from a link and sends a message", async () => {
  // Clean URL: the local test server drops the query when it redirects *.html
  await pageA.goto(url(`/messages?member=${b.id}`));
  await pageA.locator("#thread-title", { hasText: b.name }).waitFor({ timeout: 15000 });
  await pageA.fill("#message-input", "Hi Riley, are you free for a call this week?");
  await pageA.press("#message-input", "Enter");
  await pageA.locator("#message-list .messages-message.mine", { hasText: "free for a call" }).waitFor();
  await shot(pageA, "ST-18-message-sent");
});

test("ST-19 [FR-5][FR-10][S16] the other member sees the conversation with an unread badge, then replies", async () => {
  await pageB.goto(url("/messages.html"));
  const conversation = pageB.locator(".messages-conversation", { hasText: a.name });
  await conversation.waitFor({ timeout: 15000 });
  assert.ok(await conversation.locator(".messages-unread").count() > 0, "unread badge is shown");
  await shot(pageB, "ST-19a-unread");
  await conversation.click();
  await pageB.locator("#message-list", { hasText: "free for a call" }).waitFor();
  await pageB.fill("#message-input", "Yes, Thursday works.");
  await pageB.click("#message-send");
  await pageB.locator("#message-list .messages-message.mine", { hasText: "Thursday" }).waitFor();
});

test("ST-20 [FR-5][S16] new messages appear live for the other person without reloading", async () => {
  await pageA.locator("#message-list", { hasText: "Thursday works" }).waitFor({ timeout: 20000 });
  await pageA.fill("#message-input", "Great, I'll send an invite.");
  await pageA.click("#message-send");
  await pageB.locator("#message-list", { hasText: "send an invite" }).waitFor({ timeout: 20000 });
  await shot(pageB, "ST-20-live-message");
});

test("ST-21 [FR-5][S16] the sender deletes a message and it disappears for both people", async () => {
  const mine = pageA.locator(".messages-message.mine", { hasText: "send an invite" });
  await mine.locator(".messages-delete").click();
  await pageA.locator(".messages-message.deleted").first().waitFor();
  await pageB.locator(".messages-message", { hasText: "Message deleted" }).waitFor({ timeout: 20000 });
  assert.equal(await pageB.locator("#message-list", { hasText: "send an invite" }).count(), 0);
  await shot(pageB, "ST-21-message-deleted");
});

test("ST-22 [FR-5][S16] clearing a conversation empties it for that person only", async () => {
  await pageB.click("#thread-clear");
  await pageB.waitForFunction(() => document.querySelectorAll("#message-list .messages-message").length === 0, null, { timeout: 15000 });
  await shot(pageB, "ST-22-cleared");
  await pageA.reload();
  await pageA.locator(".messages-conversation", { hasText: b.name }).click();
  await pageA.locator("#message-list", { hasText: "Thursday works" }).waitFor({ timeout: 15000 });
});
