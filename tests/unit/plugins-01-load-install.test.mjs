import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const serverDir = fs.mkdtempSync(path.join(os.tmpdir(), "cb-plugins-server-"));
const ws = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-plugins-ws-")));
process.env.CHATBOT_PLUGINS_DIR = serverDir;
const plugins = await import("../../coding-agent/src/services/plugins.js");
after(() => {
  try { fs.rmSync(serverDir, { recursive: true, force: true }); } catch {}
  try { fs.rmSync(ws, { recursive: true, force: true }); } catch {}
});

function writePlugin(base, name, manifest, entryCode) {
  const dir = path.join(base, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "plugin.json"), JSON.stringify(manifest));
  if (entryCode) fs.writeFileSync(path.join(dir, manifest.entry || "index.js"), entryCode);
}

const ECHO_ENTRY = `export default {
  tools: {
    echo_upper: async (args) => String(args.text || "").toUpperCase(),
    echo_ws: async (args) => "ws:" + String(args.text || ""),
  },
  hooks: { preTool: async () => null },
};`;

test("nạp plugin máy chủ (mặc định bật) và workspace (cần enabled:true)", async () => {
  writePlugin(serverDir, "echo-server", {
    name: "echo-server", version: "1.2.0", trusted: true,
    tools: [{ name: "echo_upper", description: "Chữ hoa", parameters: { type: "object", properties: { text: { type: "string" } } } }],
  }, ECHO_ENTRY);
  const wsBase = path.join(ws, ".chatbot-plugins");
  writePlugin(wsBase, "echo-ws", { name: "echo-ws", enabled: true }, ECHO_ENTRY.replace("echo_upper", "echo_ws_only"));
  writePlugin(wsBase, "echo-off", { name: "echo-off" }, ECHO_ENTRY.replace("echo_upper", "echo_never"));

  const state = await plugins.loadPlugins(ws);
  const names = state.toolDefs.map((t) => t.function.name);
  assert.ok(names.includes("echo_upper"), `thiếu echo_upper: ${names}`);
  assert.ok(names.includes("echo_ws_only"), `thiếu echo_ws_only: ${names}`);
  assert.ok(!names.includes("echo_never"), "plugin workspace không khai enabled:true phải bị tắt");
  assert.equal(state.byTool.get("echo_upper").trusted, true);

  assert.equal(await plugins.executePluginTool(ws, "echo_upper", { text: "xin chào" }), "XIN CHÀO");
  assert.equal(await plugins.executePluginTool(ws, "echo_ws_only", { text: "abc" }), "ABC");
  assert.match(await plugins.executePluginTool(ws, "echo_never", {}), /không tìm thấy/);

  const permTrusted = plugins.pluginPermission(state, "echo_upper", "auto");
  assert.equal(permTrusted.effect, "allow");
  const permAsk = plugins.pluginPermission(state, "echo_upper", "ask");
  assert.equal(permAsk.effect, "ask");
});

test("cài đặt qua API nội bộ: chặn đường dẫn thoát, gỡ và bật/tắt được", async () => {
  assert.throws(
    () => plugins.installServerPlugin({ name: "bad-one", files: { "../evil.js": "x" } }),
    /không hợp lệ/,
  );
  assert.equal(fs.existsSync(path.join(os.tmpdir(), "evil.js")), false);
  assert.throws(
    () => plugins.installServerPlugin({ name: "Tên Không Hợp Lệ", files: { "index.js": "x" } }),
    /không hợp lệ/,
  );

  const installed = plugins.installServerPlugin({
    name: "installed-one", version: "2.0.0", description: "plugin thử cài đặt",
    files: { "index.js": ECHO_ENTRY.replaceAll("echo_upper", "echo_installed") },
    tools: [{ name: "echo_installed", description: "echo", parameters: { type: "object", properties: { text: { type: "string" } } } }],
  });
  assert.equal(installed.name, "installed-one");
  let state = await plugins.loadPlugins(ws);
  assert.ok(state.toolDefs.some((t) => t.function.name === "echo_installed"));

  const off = plugins.setServerPluginEnabled("installed-one", false);
  assert.equal(off.enabled, false);
  state = await plugins.loadPlugins(ws);
  assert.ok(!state.toolDefs.some((t) => t.function.name === "echo_installed"), "tắt plugin phải gỡ công cụ");

  plugins.setServerPluginEnabled("installed-one", true);
  assert.equal(plugins.removeServerPlugin("installed-one"), true);
  assert.equal(plugins.removeServerPlugin("installed-one"), false);
  state = await plugins.loadPlugins(ws);
  assert.ok(!state.plugins.some((p) => p.name === "installed-one"));
});
