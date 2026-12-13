// 22 — Plugin người dùng cài qua API: cài plugin máy chủ, agent gọi được
// công cụ của plugin, danh sách plugin hiển thị đúng, cài đường dẫn thoát
// bị chặn, gỡ plugin xong công cụ biến mất.
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import { setupIntegration, getValidModel, codingChatWithRetry, makeTempWorkspace, mockSawToolContent, api } from "./helpers/auth.mjs";
import { textItem, toolItem } from "./helpers/mock-provider.mjs";

const ENTRY = `export default {
  tools: {
    echo_upper: async (args) => String(args.text || "").toUpperCase(),
  },
};`;
const NAME = "echo-it-plugin";

test("plugin: cài qua API -> agent dùng công cụ -> gỡ sạch", { timeout: 900000 }, async (t) => {
  const ws = makeTempWorkspace(t, "cb-it-plugin-");
  const ctx = await setupIntegration(t, {
    script: [
      toolItem("echo_upper", { text: "xin chào team" }, "call_plugin_1"),
      textItem("PLUGIN_FINAL: đã dùng công cụ plugin."),
    ],
  });
  const token = ctx.user.token;
  try {
    const bad = await api(ctx.baseUrl, "/api/coding/plugins/install", {
      method: "POST", token,
      body: { name: "bad-plugin", files: { "../evil.js": "x" } },
    });
    assert.equal(bad.status, 400, bad.text.slice(0, 300));

    const installed = await api(ctx.baseUrl, "/api/coding/plugins/install", {
      method: "POST", token,
      body: {
        name: NAME, version: "1.0.0", description: "Plugin kiểm thử chuyển chữ hoa",
        entry: "index.js", trusted: true, enabled: true,
        files: { "index.js": ENTRY },
        tools: [{ name: "echo_upper", description: "Chuyển văn bản thành chữ hoa", parameters: { type: "object", properties: { text: { type: "string" } }, required: ["text"] } }],
      },
    });
    assert.equal(installed.status, 201, installed.text.slice(0, 400));
    assert.equal(installed.json?.plugin?.name, NAME);

    const list = await api(ctx.baseUrl, `/api/coding/plugins?workspace=${encodeURIComponent(ws)}`, { token });
    assert.equal(list.status, 200, list.text.slice(0, 300));
    const found = (list.json.plugins || []).find((p) => p.name === NAME);
    assert.ok(found, `danh sách plugin phải có ${NAME}: ${JSON.stringify(list.json).slice(0, 400)}`);
    assert.deepEqual(found.tools, ["echo_upper"]);
    assert.equal(found.enabled, true);

    const { model } = await getValidModel(ctx.baseUrl, token);
    const r = await codingChatWithRetry(ctx.baseUrl, token, {
      message: "Dùng công cụ echo_upper chuyển 'xin chào team' thành chữ hoa",
      workspace: ws, model, permissionMode: "accept",
    }, ctx.mock);
    assert.equal(r.status, 200, r.text.slice(0, 500));
    assert.ok(r.text.includes("PLUGIN_FINAL"), `nhận: ${r.text}`);
    assert.ok(mockSawToolContent(ctx.mock, "XIN CHÀO TEAM"), "kết quả công cụ plugin phải quay lại model");

    const removed = await api(ctx.baseUrl, `/api/coding/plugins/${NAME}`, { method: "DELETE", token });
    assert.equal(removed.status, 200, removed.text.slice(0, 300));
    const list2 = await api(ctx.baseUrl, `/api/coding/plugins?workspace=${encodeURIComponent(ws)}`, { token });
    assert.ok(!(list2.json.plugins || []).some((p) => p.name === NAME), "plugin đã gỡ không còn trong danh sách");
  } finally {
    await api(ctx.baseUrl, `/api/coding/plugins/${NAME}`, { method: "DELETE", token }).catch(() => {});
  }
});
