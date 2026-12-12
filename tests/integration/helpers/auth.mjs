// Helper dùng chung cho test tích hợp: gọi API, đăng ký/đăng nhập tài khoản
// tạm ngẫu nhiên, probe model, phân tích SSE của chatbot + coding chat,
// và dựng workspace tạm cho các test cần sửa file.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export async function api(baseUrl, pathname, { method = "GET", token = null, body = undefined, headers = {} } = {}) {
  const res = await fetch(`${baseUrl}${pathname}`, {
    signal: AbortSignal.timeout(300000),
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text().catch(() => "");
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, ok: res.ok, json, text };
}

export function randomUsername(prefix = "it") {
  return `${prefix}${crypto.randomBytes(5).toString("hex")}`;
}

export function randomPassword() {
  return `Mock-pass-${crypto.randomBytes(4).toString("hex")}9`;
}

export async function registerUser(baseUrl, { username = randomUsername(), password = randomPassword() } = {}) {
  const r = await api(baseUrl, "/api/auth/register", { method: "POST", body: { username, password } });
  return { ...r, username, password };
}

export async function loginUser(baseUrl, username, password) {
  return api(baseUrl, "/api/auth/login", { method: "POST", body: { username, password } });
}

export async function createTestUser(baseUrl) {
  const reg = await registerUser(baseUrl);
  if (reg.status !== 201 || !reg.json?.token || !reg.json?.user) {
    throw new Error(`Đăng ký tài khoản tạm thất bại: HTTP ${reg.status} ${reg.text.slice(0, 300)}`);
  }
  return { token: reg.json.token, user: reg.json.user, username: reg.username, password: reg.password };
}

export async function probeModels(baseUrl, token) {
  const r = await api(baseUrl, "/api/models/probe", { method: "POST", token, body: {} });
  if (r.status !== 200) {
    throw new Error(`POST /api/models/probe thất bại: HTTP ${r.status} ${r.text.slice(0, 300)}`);
  }
  return r.json;
}

export function pickProbedModel(record) {
  const working = Array.isArray(record?.working) ? record.working : [];
  const model = working.find((id) => String(id).startsWith("nvidia/")) || working[0];
  if (!model) {
    throw new Error(`Probe không có model nào "working" (record=${JSON.stringify(record).slice(0, 300)}) — kiểm tra mạng models.dev/NVIDIA trong môi trường test`);
  }
  return model;
}

export async function getValidModel(baseUrl, token) {
  let record;
  try {
    record = await probeModels(baseUrl, token);
  } catch (e) {
    // Probe có thể lỗi tạm thời do mạng tới models.dev/NVIDIA chập chờn;
    // thử lại đúng một lần (probe đang chạy dở phía server sẽ được nối tiếp).
    console.warn(`[integration] probe lần 1 lỗi (${e.message}), thử lại...`);
    record = await probeModels(baseUrl, token);
  }
  return { model: pickProbedModel(record), record };
}

// POST /api/chat/stream: đọc trọn body SSE rồi phân tích delta/[DONE].
export async function chatStream(baseUrl, { token = null, message, model = undefined, extraBody = {} } = {}) {
  const r = await api(baseUrl, "/api/chat/stream", {
    method: "POST", token,
    body: { message, ...(model !== undefined ? { model } : {}), ...extraBody },
  });
  return { ...r, parsed: parseChatSse(r.text) };
}

export function parseChatSse(text) {
  let content = "";
  let done = false;
  const events = [];
  for (const line of String(text || "").split(/\r?\n/)) {
    const t = line.trim();
    if (!t.startsWith("data:")) continue;
    const payload = t.slice(5).trim();
    if (payload === "[DONE]") { done = true; continue; }
    try {
      const j = JSON.parse(payload);
      events.push(j);
      content += j.choices?.[0]?.delta?.content || "";
    } catch {}
  }
  return { content, done, events };
}

// POST /api/coding/chat/stream: SSE dạng {type:"session"|"tool.update"|"text.delta"|"done"|...}
export async function codingChat(baseUrl, token, { message, workspace, model = undefined, permissionMode = "accept", profile = "build", sessionId = undefined, extraBody = {} } = {}) {
  const r = await api(baseUrl, "/api/coding/chat/stream", {
    method: "POST", token,
    body: {
      message,
      ...(workspace !== undefined ? { workspace } : {}),
      ...(model !== undefined ? { model } : {}),
      ...(sessionId !== undefined ? { sessionId } : {}),
      permissionMode, profile, ...extraBody,
    },
  });
  const events = parseCodingSse(r.text);
  return {
    ...r,
    events,
    text: events.filter((e) => e.type === "text.delta").map((e) => String(e.text || "")).join(""),
    sessionId: events.find((e) => e.type === "session" || e.type === "done")?.sessionId || sessionId || null,
  };
}

// codingChat kèm retry MỘT lần khi SSE báo "error" mà mock CHƯA tiêu thụ
// kịch bản nào (remaining không đổi): server con thỉnh thoảng lỗi ngay lượt
// đầu vì phải tải models.dev qua mạng chậm trước khi gọi được mock — retry
// khi kịch bản còn nguyên là an toàn và không che giấu lỗi thật (lượt hai
// vẫn assert đầy đủ như thường).
export async function codingChatWithRetry(baseUrl, token, opts, mock) {
  const before = mock ? mock.remaining : null;
  const first = await codingChat(baseUrl, token, opts);
  const failedEarly =
    first.events.some((e) => e.type === "error") &&
    (mock ? mock.remaining === before : true);
  if (!failedEarly) return first;
  return codingChat(baseUrl, token, opts);
}

export function parseCodingSse(text) {
  const events = [];
  for (const line of String(text || "").split(/\r?\n/)) {
    const t = line.trim();
    if (!t.startsWith("data:")) continue;
    const payload = t.slice(5).trim();
    if (!payload || payload === "[DONE]") continue;
    try { events.push(JSON.parse(payload)); } catch {}
  }
  return events;
}

// Các lượt gọi chat thật tới mock (bỏ lượt probe "ping" và GET /models).
export function mockChatRequests(mock) {
  return mock.requests.filter((r) => r.kind === "chat");
}

// Tìm nội dung tool result đã được đưa lại cho model ở các request sau.
export function mockSawToolContent(mock, needle) {
  return mockChatRequests(mock).some((r) =>
    (r.body?.messages || []).some((m) => m.role === "tool" && String(m.content || "").includes(needle)),
  );
}

export function makeTempWorkspace(t, prefix = "cb-it-ws-") {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  if (t && typeof t.after === "function") {
    t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });
  }
  return dir;
}

// Dựng context một test file: mock provider + server con + tài khoản tạm,
// tự dọn theo thứ tự stop server -> xoá dữ liệu user trong DB -> đóng mock.
export async function setupIntegration(t, { script = [], withUser = true } = {}) {
  const { createMockProvider } = await import("./mock-provider.mjs");
  const { bootServer } = await import("./boot-server.mjs");
  const { cleanupTestUser } = await import("./cleanup.mjs");
  const { acquireFileLock } = await import("./file-lock.mjs");
  // Xếp hàng các test file song song: tránh nhiều server con cùng tranh
  // SQLite mặc định dùng chung ("database is locked" lúc boot).
  const releaseLock = await acquireFileLock();
  const mock = await createMockProvider(script);
  let server = null;
  let user = null;
  try {
    try {
      server = await bootServer({ mockUrl: mock.url });
    } catch (e) {
      // Boot có thể vấp "database is locked" tức thời (server dev dùng chung
      // DB mặc định) — thử lại một lần với cổng mới.
      console.warn(`[integration] boot lần 1 lỗi (${e.message}), thử lại...`);
      server = await bootServer({ mockUrl: mock.url });
    }
    if (withUser) user = await createTestUser(server.baseUrl);
  } catch (e) {
    if (server) await server.stop().catch(() => {});
    await mock.close().catch(() => {});
    releaseLock();
    throw e;
  }
  t.after(async () => {
    await server.stop().catch(() => {});
    if (user?.user?.id) {
      let errs = cleanupTestUser(user.user.id);
      if (errs.length) {
        await new Promise((r) => setTimeout(r, 1500));
        errs = cleanupTestUser(user.user.id);
      }
      if (errs.length) console.warn(`[integration cleanup] còn sót: ${errs.join("; ")}`);
    }
    await mock.close().catch(() => {});
    releaseLock();
  });
  return {
    mock, server, baseUrl: server.baseUrl, user,
    // Cho test tự đăng ký tài khoản (vd test auth): đặt user để hook dọn dẹp
    // của setupIntegration xoá đúng userId đó sau khi server đã dừng.
    trackCleanupUser(u) { user = u; },
  };
}
