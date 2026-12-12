// 10 — Compact: phiên có ít nhất user+assistant text (tạo bằng mock),
// POST compact với mock kịch bản trả bản tóm tắt — kiểm tra summary trả về
// và (đọc trực tiếp coding.db) system_prompt của phiên đã bị xoá rỗng.
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setupIntegration, getValidModel, codingChatWithRetry, makeTempWorkspace, api } from "./helpers/auth.mjs";
import { PROJECT_ROOT } from "./helpers/boot-server.mjs";
import { textItem } from "./helpers/mock-provider.mjs";

const SUMMARY = "Tóm tắt nén: người dùng yêu cầu kiểm thử compact, trợ lý đã xác nhận sẵn sàng.";

function readSystemPrompt(sessionId) {
  const db = new DatabaseSync(path.join(PROJECT_ROOT, "coding-agent", "data", "coding.db"), { readOnly: true });
  try {
    const row = db.prepare("SELECT system_prompt FROM sessions WHERE id = ?").get(sessionId);
    return row?.system_prompt ?? null;
  } finally { db.close(); }
}

test("compact trả summary từ mock và xoá rỗng system_prompt trong coding.db", { timeout: 600000 }, async (t) => {
  const ws = makeTempWorkspace(t);
  const ctx = await setupIntegration(t, {
    script: [
      textItem("Trợ lý xác nhận đã sẵn sàng để nén ngữ cảnh."),
      textItem(SUMMARY),
    ],
  });
  const token = ctx.user.token;
  const { model } = await getValidModel(ctx.baseUrl, token);

  const chat = await codingChatWithRetry(ctx.baseUrl, token, {
    message: "Phiên này dùng để kiểm thử compact tích hợp",
    workspace: ws, model, permissionMode: "accept",
  }, ctx.mock);
  assert.equal(chat.status, 200, chat.text.slice(0, 500));
  assert.ok(chat.sessionId);
  assert.ok(
    (readSystemPrompt(chat.sessionId) || "").length > 0,
    "trước compact, system_prompt đóng băng của phiên phải không rỗng",
  );

  const compact = await api(ctx.baseUrl, `/api/coding/sessions/${chat.sessionId}/compact`, {
    method: "POST", token, body: {},
  });
  assert.equal(compact.status, 200, compact.text.slice(0, 400));
  assert.equal(compact.json?.summary, SUMMARY, "summary phải đúng kịch bản mock trả");

  assert.equal(
    readSystemPrompt(chat.sessionId), "",
    "sau compact, system_prompt trong coding.db phải bị xoá rỗng",
  );
  assert.equal(ctx.mock.remaining, 0, "phải tiêu thụ đúng kịch bản chat + compact");
});
