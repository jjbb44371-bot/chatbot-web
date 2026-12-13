// 16 — Kịch bản thực tế khắc nghiệt cho Coding Agent qua mock provider:
// patch nhiều file hỏng một file (không áp dụng dở), gọi công cụ bịa/
// tham số sai, cách ly môi trường shell, undo/redo nhiều lượt sửa,
// lệnh nền, subagent, và chống lặp vô hạn (doom loop).
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setupIntegration, getValidModel, codingChatWithRetry, makeTempWorkspace, mockSawToolContent, mockChatRequests, api } from "./helpers/auth.mjs";
import { textItem, toolItem } from "./helpers/mock-provider.mjs";

test("coding agent: patch hỏng một file, công cụ sai, undo nhiều lượt, job nền, subagent, doom loop", { timeout: 900000 }, async (t) => {
  const ws = makeTempWorkspace(t, "cb-it-resil-");
  fs.writeFileSync(path.join(ws, "note.txt"), "dòng đầu của note\n", "utf8");

  const BAD_PATCH = "*** Begin Patch\n*** Add File: good.txt\n+nếu patch áp dụng dở sẽ thấy file này\n*** Update File: missing.txt\n@@\n-cũ\n+mới\n*** End Patch";
  const readLoop = () => toolItem("read", { path: "note.txt" }, `call_loop_${Math.random().toString(36).slice(2, 8)}`);

  const ctx = await setupIntegration(t, {
    script: [
      // 1) Patch hai file, một file không tồn tại -> lỗi, không áp dụng dở.
      toolItem("patch", { patch: BAD_PATCH }, "call_patch_1"),
      textItem("PATCHFAIL_FINAL"),
      // 2) Công cụ bịa + tham số sai kiểu -> vòng lặp vẫn sống và kết thúc.
      toolItem("tool_bia_dat", { foo: 1 }, "call_bad_1"),
      toolItem("read", { path: 999 }, "call_bad_2"),
      textItem("BADTOOL_FINAL"),
      // 3) Shell không được thừa hưởng bí mật của tiến trình máy chủ.
      toolItem("shell", { command: "printenv" }, "call_env_1"),
      textItem("ENV_FINAL"),
      // 4) Ba lượt sửa liên tiếp để undo/redo kiểm chứng ở dưới.
      toolItem("write", { path: "undo.txt", content: "v1\n" }, "call_u1"),
      toolItem("edit", { path: "undo.txt", oldText: "v1", newText: "v2" }, "call_u2"),
      toolItem("edit", { path: "undo.txt", oldText: "v2", newText: "v3" }, "call_u3"),
      textItem("UNDO_FINAL"),
      // 5) Lệnh nền.
      toolItem("shell", { command: "node", args: ["-e", "console.log('bg-start'); setTimeout(() => console.log('bg-end'), 1000)"], background: true }, "call_bg_1"),
      textItem("BG_FINAL"),
      // 6) Subagent explore đọc file.
      toolItem("subagent", { tasks: [{ profile: "explore", task: "Đọc note.txt và cho biết dòng đầu tiên" }] }, "call_sub_1"),
      toolItem("read", { path: "note.txt" }, "call_sub_child_1"),
      textItem("CHILD_DONE"),
      textItem("PARENT_DONE"),
      // 7) Doom loop: cùng một lời gọi đọc lặp lại -> dừng và ép trả lời cuối.
      readLoop(), readLoop(), readLoop(), readLoop(),
      textItem("LOOP_FINAL"),
    ],
  });
  const { model } = await getValidModel(ctx.baseUrl, ctx.user.token);
  const chat = (message) => codingChatWithRetry(ctx.baseUrl, ctx.user.token, {
    message, workspace: ws, model, permissionMode: "accept",
  }, ctx.mock);

  // 1) Patch hỏng
  let r = await chat("Áp dụng bản vá sửa hai file");
  assert.equal(r.status, 200, r.text.slice(0, 400));
  assert.ok(r.text.includes("PATCHFAIL_FINAL"), `kỳ vọng model kết thúc sau lỗi patch, nhận: ${r.text}`);
  assert.equal(fs.existsSync(path.join(ws, "good.txt")), false, "patch lỗi không được áp dụng một phần");
  assert.ok(mockSawToolContent(ctx.mock, "Lỗi"), "kết quả lỗi patch phải quay lại model");

  // 2) Công cụ sai
  r = await chat("Gọi công cụ lạ và đọc tham số sai");
  assert.ok(r.text.includes("BADTOOL_FINAL"), `kỳ vọng kết thúc bình thường sau công cụ sai, nhận: ${r.text}`);

  // 3) Cách ly môi trường shell
  r = await chat("Liệt kê biến môi trường của shell");
  assert.ok(r.text.includes("ENV_FINAL"));
  const toolTexts = mockChatRequests(ctx.mock)
    .flatMap((q) => (q.body?.messages || []).filter((m) => m.role === "tool").map((m) => String(m.content || "")))
    .join("\n");
  assert.ok(!toolTexts.includes("test-mock-key"), "shell của agent không được thấy API key máy chủ");
  assert.ok(!toolTexts.includes("NVIDIA_API_KEY="), "printenv không được chứa NVIDIA_API_KEY");

  // 4) Undo/redo nhiều lượt
  r = await chat("Tạo undo.txt rồi sửa hai lần");
  assert.ok(r.text.includes("UNDO_FINAL"), `nhận: ${r.text}`);
  const undoFile = path.join(ws, "undo.txt");
  assert.equal(fs.readFileSync(undoFile, "utf8"), "v3\n");
  assert.ok(r.sessionId, "phải lấy được sessionId để undo");
  let u = await api(ctx.baseUrl, `/api/coding/sessions/${r.sessionId}/undo`, { method: "POST", token: ctx.user.token, body: {} });
  assert.equal(u.json?.status, "done", JSON.stringify(u.json));
  assert.equal(fs.readFileSync(undoFile, "utf8"), "v2\n");
  u = await api(ctx.baseUrl, `/api/coding/sessions/${r.sessionId}/undo`, { method: "POST", token: ctx.user.token, body: {} });
  assert.equal(u.json?.status, "done", JSON.stringify(u.json));
  assert.equal(fs.readFileSync(undoFile, "utf8"), "v1\n");
  u = await api(ctx.baseUrl, `/api/coding/sessions/${r.sessionId}/redo`, { method: "POST", token: ctx.user.token, body: {} });
  assert.equal(u.json?.status, "done", JSON.stringify(u.json));
  assert.equal(fs.readFileSync(undoFile, "utf8"), "v2\n");

  // 5) Lệnh nền chạy đến hoàn tất và tra cứu được
  r = await chat("Chạy lệnh nền in bg-end");
  assert.ok(r.text.includes("BG_FINAL"), `nhận: ${r.text}`);
  const jobMatch = JSON.stringify(r.events).match(/job_[a-z0-9]+/i);
  assert.ok(jobMatch, `kết quả shell nền phải chứa jobId: ${JSON.stringify(r.events).slice(0, 600)}`);
  let job = null;
  for (let i = 0; i < 40; i++) {
    const jr = await api(ctx.baseUrl, `/api/coding/jobs/${jobMatch[0]}`, { token: ctx.user.token });
    job = jr.json?.job;
    if (job && job.status !== "running") break;
    await new Promise((res) => setTimeout(res, 500));
  }
  assert.equal(job?.status, "completed", JSON.stringify(job));
  assert.match(job.output || "", /bg-end/);

  // 6) Subagent
  r = await chat("Nhờ subagent đọc note.txt");
  assert.ok(r.text.includes("PARENT_DONE"), `kỳ vọng cha nhận kết quả con rồi kết thúc, nhận: ${r.text}`);
  assert.ok(mockSawToolContent(ctx.mock, "dòng đầu của note"), "subagent phải đọc được note.txt");

  // 7) Doom loop bị chặn, agent vẫn kết thúc bằng câu trả lời cuối
  r = await chat("Đọc note.txt lặp lại mãi");
  assert.equal(r.status, 200, r.text.slice(0, 400));
  assert.ok(r.text.includes("LOOP_FINAL"), `kỳ vọng ép trả lời cuối sau doom loop, nhận: ${r.text}`);
});
