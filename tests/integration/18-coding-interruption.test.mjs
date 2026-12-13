// 18 — Gián đoạn và khôi phục: lệnh nền bị mất khi máy chủ chết giữa
// chừng phải còn tra cứu được ở trạng thái "interrupted" sau khi khởi
// động lại; SSE bị ngắt giữa lượt chạy chậm phải giữ được phiên đã lưu
// và máy chủ vẫn khỏe.
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import { setupIntegration, getValidModel, codingChatWithRetry, makeTempWorkspace, api } from "./helpers/auth.mjs";
import { bootServer } from "./helpers/boot-server.mjs";
import { textItem, toolItem } from "./helpers/mock-provider.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("interruption: job nền interrupted sau restart, phiên còn nguyên sau khi SSE đứt", { timeout: 900000 }, async (t) => {
  const ws = makeTempWorkspace(t, "cb-it-interrupt-");
  const ctx = await setupIntegration(t, {
    script: [
      // Lượt 1: lệnh nền dài hạn để giết máy chủ giữa chừng.
      toolItem("shell", { command: "node", args: ["-e", "console.log('bg-alive'); setTimeout(() => {}, 120000)"], background: true }, "call_bg_long"),
      textItem("BG_STARTED"),
      // Lượt 2: lệnh chậm bị ngắt bằng cách đóng SSE giữa chừng.
      toolItem("shell", { command: "sleep 6; echo slow-done" }, "call_slow_1"),
      textItem("SLOW_FINAL"),
    ],
  });
  const { model } = await getValidModel(ctx.baseUrl, ctx.user.token);
  const chat = (message) => codingChatWithRetry(ctx.baseUrl, ctx.user.token, {
    message, workspace: ws, model, permissionMode: "accept",
  }, ctx.mock);

  // --- Lệnh nền đang chạy ---
  const r1 = await chat("Chạy lệnh nền dài");
  assert.ok(r1.text.includes("BG_STARTED"), `nhận: ${r1.text}`);
  const jobMatch = JSON.stringify(r1.events).match(/job_[a-z0-9]+/i);
  assert.ok(jobMatch, `phải có jobId: ${JSON.stringify(r1.events).slice(0, 500)}`);
  const jobId = jobMatch[0];
  const running = await api(ctx.baseUrl, `/api/coding/jobs/${jobId}`, { token: ctx.user.token });
  assert.equal(running.json?.job?.status, "running", JSON.stringify(running.json));

  // --- SSE đứt giữa lượt chậm ---
  const controller = new AbortController();
  let sessionId2 = null;
  const streamRes = await fetch(`${ctx.baseUrl}/api/coding/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${ctx.user.token}` },
    body: JSON.stringify({ message: "Chạy lệnh chậm rồi tôi sẽ ngắt kết nối", workspace: ws, model, permissionMode: "accept" }),
    signal: controller.signal,
  });
  assert.equal(streamRes.status, 200);
  const reader = streamRes.body.getReader();
  const decoder = new TextDecoder();
  let collected = "";
  while (!collected.includes('"session"') && collected.length < 200000) {
    const { done, value } = await reader.read();
    if (done) break;
    collected += decoder.decode(value, { stream: true });
  }
  const sidMatch = collected.match(/"sessionId"\s*:\s*"([^"]+)"/);
  assert.ok(sidMatch, `phải nhận được session event trước khi ngắt: ${collected.slice(0, 400)}`);
  sessionId2 = sidMatch[1];
  controller.abort();
  try { await reader.read(); } catch {}
  await sleep(2500);

  const health = await api(ctx.baseUrl, "/api/health");
  assert.equal(health.status, 200, "máy chủ phải vẫn khỏe sau khi SSE đứt");
  const ses = await api(ctx.baseUrl, `/api/coding/sessions/${sessionId2}`, { token: ctx.user.token });
  assert.equal(ses.status, 200, ses.text.slice(0, 300));
  assert.ok(
    (ses.json.events || []).some((e) => e.kind === "text" && e.role === "user" && String(e.content).includes("Chạy lệnh chậm")),
    "tin nhắn người dùng của lượt bị ngắt phải đã lưu trong phiên",
  );
  const jobAfterAbort = await api(ctx.baseUrl, `/api/coding/jobs/${jobId}`, { token: ctx.user.token });
  assert.equal(jobAfterAbort.json?.job?.status, "running", "job nền không bị ảnh hưởng bởi SSE của lượt khác đứt");

  // --- Giết máy chủ rồi khởi động lại trên cùng DB ---
  const child = ctx.server.child;
  child.kill("SIGKILL");
  for (let i = 0; i < 40 && child.exitCode === null && !child.signalCode; i++) await sleep(250);
  assert.ok(child.exitCode !== null || !!child.signalCode, "tiến trình máy chủ cũ phải đã chết");

  const server2 = await bootServer({ mockUrl: ctx.mock.url });
  try {
    const job2 = await api(server2.baseUrl, `/api/coding/jobs/${jobId}`, { token: ctx.user.token });
    assert.equal(job2.status, 200, job2.text.slice(0, 300));
    assert.equal(job2.json?.job?.status, "interrupted",
      "job đang chạy dở khi máy chủ chết phải thành interrupted sau khởi động lại, không biến mất");
    assert.match(job2.json?.job?.output || "", /bg-alive/);

    const ses2 = await api(server2.baseUrl, `/api/coding/sessions/${sessionId2}`, { token: ctx.user.token });
    assert.equal(ses2.status, 200, "phiên của lượt bị ngắt SSE phải còn sau restart");
    assert.ok((ses2.json.events || []).some((e) => e.kind === "text" && e.role === "user"));

    const health2 = await api(server2.baseUrl, "/api/health");
    assert.equal(health2.status, 200);
  } finally {
    await server2.stop().catch(() => {});
  }
});
