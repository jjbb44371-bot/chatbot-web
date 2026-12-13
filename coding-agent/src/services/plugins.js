"use strict";
/* ===== Plugin cài đặt được cho Coding Agent =====
   Plugin là một thư mục chứa plugin.json + mô-đun entry (ESM). Entry xuất
   ra (mặc định / export plugin / qua register(ctx)) các đóng góp:
     tools: { tenCongCu: async (args, ctx) => ketQua }
     hooks: { preTool?, postTool? }   (đi qua harness hooks, khoanh theo workspace)
   Khai báo công cụ trong manifest.tools là [{name, description, parameters}]
   — định dạng của giao diện hàm OpenAI. Hai nơi cài đặt:
     - Máy chủ: coding-agent/data/plugins/<name>/  (mặc định bật; cài qua
       POST /api/coding/plugins/install hoặc chép thư mục trực tiếp)
     - Workspace: <workspace>/.chatbot-plugins/<name>/ (phải khai
       "enabled": true trong manifest mới kích hoạt — mã trong workspace
       chỉ chạy khi chủ workspace chủ động bật)
   Mã plugin chạy trong tiến trình máy chủ với quyền của nó: chỉ cài
   plugin tin cậy. Công cụ plugin không khai trusted thì qua cổng duyệt
   như máy chủ MCP chưa tin cậy (ask/auto hỏi, accept cho chạy). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHook } from "../agent/harness/hooks.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_PLUGINS_DIR = process.env.CHATBOT_PLUGINS_DIR
  || path.join(__dirname, "..", "..", "data", "plugins");
const WORKSPACE_PLUGINS_DIR = ".chatbot-plugins";
const NAME_RE = /^[a-z0-9][a-z0-9-_]{0,63}$/;
const TOOL_RE = /^[a-z][a-z0-9_]{0,63}$/;
const MAX_FILES = 50;
const MAX_FILE_BYTES = 512 * 1024;
const MAX_TOTAL_BYTES = 2 * 1024 * 1024;
const EXEC_TIMEOUT_MS = 60000;

const stateCache = new Map(); // workspaceRoot|"" -> {sig, plugins, toolDefs, byTool, errors}
const hookUnsubscribers = new Map(); // pluginKey@workspaceRoot -> unsubscribe

export function validatePluginName(name) {
  return typeof name === "string" && NAME_RE.test(name);
}

function safeJoin(base, rel) {
  const target = path.resolve(base, String(rel || ""));
  if (target !== base && !target.startsWith(base + path.sep)) return null;
  return target;
}

function scanPlugins(baseDir, source) {
  const out = [];
  if (!baseDir || !fs.existsSync(baseDir)) return out;
  let dirs;
  try { dirs = fs.readdirSync(baseDir, { withFileTypes: true }); } catch { return out; }
  for (const d of dirs.filter((x) => x.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    const dir = path.join(baseDir, d.name);
    const manifestPath = path.join(dir, "plugin.json");
    if (!fs.existsSync(manifestPath)) continue;
    let manifest = null;
    try { manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")); }
    catch (e) { out.push({ name: d.name, source, dir, error: `plugin.json không hợp lệ: ${e.message}`, enabled: false }); continue; }
    if (!validatePluginName(d.name)) {
      out.push({ name: d.name, source, dir, error: "Tên thư mục plugin không hợp lệ (chỉ [a-z0-9-_])", enabled: false });
      continue;
    }
    const entryRel = typeof manifest.entry === "string" && manifest.entry ? manifest.entry : "index.js";
    const entryPath = safeJoin(dir, entryRel);
    if (!entryPath || !fs.existsSync(entryPath)) {
      out.push({ name: d.name, source, dir, error: `File entry không tồn tại trong plugin: ${entryRel}`, enabled: false });
      continue;
    }
    const enabled = source === "server" ? manifest.enabled !== false : manifest.enabled === true;
    let sig = "";
    try { sig = `${fs.statSync(manifestPath).mtimeMs}:${fs.statSync(entryPath).mtimeMs}`; } catch {}
    out.push({
      name: d.name, source, dir, manifestPath, entryPath, sig,
      version: String(manifest.version || "0.0.0"),
      description: String(manifest.description || ""),
      trusted: manifest.trusted === true,
      enabled,
      manifest,
    });
  }
  return out;
}

function pluginKey(workspaceRoot, plugin) {
  return `${plugin.source}:${plugin.name}@${workspaceRoot || ""}`;
}

async function importPluginModule(plugin) {
  const url = pathToFileURL(plugin.entryPath).href + `?v=${encodeURIComponent(plugin.sig || "1")}`;
  return import(url);
}

function normalizeContributions(mod, api) {
  const out = { tools: {}, hooks: [] };
  const collect = (obj) => {
    if (!obj || typeof obj !== "object") return;
    if (obj.tools && typeof obj.tools === "object") {
      for (const [name, fn] of Object.entries(obj.tools)) {
        if (typeof fn === "function") out.tools[name] = fn;
      }
    }
    const hooks = obj.hooks || obj;
    if (typeof hooks.preTool === "function" || typeof hooks.postTool === "function")
      out.hooks.push({ preTool: hooks.preTool, postTool: hooks.postTool });
  };
  collect(mod?.default);
  collect(mod?.plugin);
  collect(mod);
  if (typeof mod?.register === "function") collect(mod.register(api));
  else if (typeof mod?.default?.register === "function") collect(mod.default.register(api));
  return out;
}

export async function loadPlugins(workspaceRoot = null) {
  const wsRoot = workspaceRoot ? String(workspaceRoot) : "";
  const candidates = [
    ...scanPlugins(SERVER_PLUGINS_DIR, "server"),
    ...(wsRoot ? scanPlugins(path.join(wsRoot, WORKSPACE_PLUGINS_DIR), "workspace") : []),
  ];
  const sig = candidates.map((c) => `${c.source}:${c.name}:${c.sig}:${c.enabled}`).join("|");
  const cached = stateCache.get(wsRoot);
  if (cached && cached.sig === sig) return cached;

  const plugins = [];
  const toolDefs = [];
  const byTool = new Map();
  const errors = [];

  for (const plugin of candidates) {
    const meta = {
      name: plugin.name, version: plugin.version || "", description: plugin.description || "",
      source: plugin.source, enabled: plugin.enabled, trusted: plugin.trusted === true,
      tools: [], error: plugin.error || "",
    };
    plugins.push(meta);
    if (plugin.error || !plugin.enabled) continue;
    try {
      const key = pluginKey(wsRoot, plugin);
      const contributions = normalizeContributions(await importPluginModule(plugin), {
        workspaceRoot: wsRoot || null,
        plugin: { name: plugin.name, version: plugin.version, source: plugin.source },
        log: (...a) => console.log(`[plugin:${plugin.name}]`, ...a),
      });
      // Hooks: đăng ký một lần cho phiên bản plugin này, khoanh theo workspace.
      const prevUnsub = hookUnsubscribers.get(key);
      if (prevUnsub) { try { prevUnsub(); } catch {} hookUnsubscribers.delete(key); }
      for (const hook of contributions.hooks) {
        const unsub = registerHook({
          preTool: typeof hook.preTool === "function"
            ? async (ctx) => (ctx.workspaceRoot === wsRoot ? hook.preTool(ctx) : null) : undefined,
          postTool: typeof hook.postTool === "function"
            ? async (ctx) => (ctx.workspaceRoot === wsRoot ? hook.postTool(ctx) : undefined) : undefined,
        });
        hookUnsubscribers.set(key, unsub);
      }
      const declared = new Map(
        (Array.isArray(plugin.manifest.tools) ? plugin.manifest.tools : [])
          .filter((t) => t && typeof t.name === "string")
          .map((t) => [t.name, t]),
      );
      for (const [toolName, fn] of Object.entries(contributions.tools)) {
        if (!TOOL_RE.test(toolName)) {
          meta.error = `Tên công cụ không hợp lệ: ${toolName}`;
          continue;
        }
        if (byTool.has(toolName)) {
          meta.error = `Công cụ ${toolName} trùng với plugin khác, đã bỏ qua`;
          continue;
        }
        const decl = declared.get(toolName);
        byTool.set(toolName, { plugin: plugin.name, fn, trusted: plugin.trusted === true, source: plugin.source });
        meta.tools.push(toolName);
        toolDefs.push({
          type: "function",
          function: {
            name: toolName,
            description: decl?.description || `Công cụ của plugin "${plugin.name}"`,
            parameters: decl?.parameters && typeof decl.parameters === "object"
              ? decl.parameters : { type: "object", properties: {} },
          },
        });
      }
    } catch (e) {
      meta.error = String(e?.message || e).slice(0, 300);
      errors.push({ name: plugin.name, error: meta.error });
    }
  }

  const state = { sig, plugins, toolDefs, byTool, errors };
  stateCache.set(wsRoot, state);
  return state;
}

export function pluginPermission(state, toolName, mode) {
  const rec = state?.byTool?.get(toolName);
  if (!rec) return null;
  if (rec.trusted) {
    return mode === "ask"
      ? { effect: "ask", reason: `Công cụ plugin "${rec.plugin}" cần bạn duyệt`, resource: toolName }
      : { effect: "allow", resource: toolName };
  }
  return mode === "accept"
    ? { effect: "allow", resource: toolName }
    : { effect: "ask", reason: `Công cụ từ plugin chưa tin cậy "${rec.plugin}" — cần bạn duyệt`, resource: toolName };
}

export async function executePluginTool(workspaceRoot, toolName, args, ctx = {}) {
  const state = await loadPlugins(workspaceRoot);
  const rec = state.byTool.get(toolName);
  if (!rec) return `Lỗi: không tìm thấy công cụ plugin ${toolName} (plugin chưa cài, đang tắt, hoặc trùng tên)`;
  const run = Promise.resolve().then(() => rec.fn(args && typeof args === "object" ? args : {}, {
    workspaceRoot: workspaceRoot || null,
    userId: ctx.userId ?? 0,
    profile: ctx.profile || "build",
    permissionMode: ctx.permissionMode || "ask",
    signal: ctx.signal || null,
    plugin: rec.plugin,
  }));
  const timeout = new Promise((_, reject) => {
    const t = setTimeout(() => reject(new Error(`Công cụ plugin ${toolName} quá thời gian (${EXEC_TIMEOUT_MS / 1000}s)`)), EXEC_TIMEOUT_MS);
    t.unref?.();
  });
  const result = await Promise.race([run, timeout]);
  const text = typeof result === "string" ? result : JSON.stringify(result ?? null);
  return String(text).slice(0, 12000);
}

/* ===== Cài đặt qua API (chỉ plugin phía máy chủ) ===== */
function clearPluginCaches() {
  stateCache.clear();
  for (const unsub of hookUnsubscribers.values()) { try { unsub(); } catch {} }
  hookUnsubscribers.clear();
}

export function installServerPlugin({ name, version = "1.0.0", description = "", entry = "index.js", trusted = false, enabled = true, tools = [], files = {} } = {}) {
  if (!validatePluginName(name)) {
    const e = new Error("Tên plugin không hợp lệ (chỉ [a-z0-9-_], tối đa 64 ký tự)"); e.statusCode = 400; throw e;
  }
  const entries = Object.entries(files && typeof files === "object" ? files : {});
  if (!entries.length || entries.length > MAX_FILES) {
    const e = new Error(`Plugin cần từ 1 đến ${MAX_FILES} file`); e.statusCode = 400; throw e;
  }
  let total = 0;
  const prepared = [];
  for (const [rel, content] of entries) {
    if (typeof content !== "string") { const e = new Error(`Nội dung file ${rel} phải là chuỗi văn bản`); e.statusCode = 400; throw e; }
    const dest = safeJoin(path.join(SERVER_PLUGINS_DIR, name), rel);
    if (!dest) { const e = new Error(`Đường dẫn file không hợp lệ: ${rel}`); e.statusCode = 400; throw e; }
    const bytes = Buffer.byteLength(content, "utf8");
    total += bytes;
    if (bytes > MAX_FILE_BYTES) { const e = new Error(`File ${rel} quá lớn (tối đa ${MAX_FILE_BYTES / 1024}KB)`); e.statusCode = 400; throw e; }
    prepared.push([dest, content]);
  }
  if (total > MAX_TOTAL_BYTES) { const e = new Error("Tổng dung lượng plugin quá lớn (tối đa 2MB)"); e.statusCode = 400; throw e; }
  const entryDest = safeJoin(path.join(SERVER_PLUGINS_DIR, name), entry);
  if (!entryDest) { const e = new Error("Đường dẫn entry không hợp lệ"); e.statusCode = 400; throw e; }

  const dir = path.join(SERVER_PLUGINS_DIR, name);
  fs.mkdirSync(dir, { recursive: true });
  for (const [dest, content] of prepared) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, content, { mode: 0o644 });
  }
  const manifest = {
    name, version: String(version || "1.0.0"), description: String(description || ""),
    entry: String(entry || "index.js"), trusted: trusted === true, enabled: enabled !== false,
    tools: Array.isArray(tools) ? tools : [],
  };
  fs.writeFileSync(path.join(dir, "plugin.json"), JSON.stringify(manifest, null, 2) + "\n", { mode: 0o600 });
  clearPluginCaches();
  return { name, version: manifest.version, description: manifest.description, source: "server", enabled: manifest.enabled, trusted: manifest.trusted, tools: manifest.tools.map((t) => t?.name).filter(Boolean) };
}

export function removeServerPlugin(name) {
  if (!validatePluginName(name)) { const e = new Error("Tên plugin không hợp lệ"); e.statusCode = 400; throw e; }
  const dir = safeJoin(SERVER_PLUGINS_DIR, name);
  if (!dir || !fs.existsSync(dir)) return false;
  fs.rmSync(dir, { recursive: true, force: true });
  clearPluginCaches();
  return true;
}

export function setServerPluginEnabled(name, enabled) {
  if (!validatePluginName(name)) { const e = new Error("Tên plugin không hợp lệ"); e.statusCode = 400; throw e; }
  const manifestPath = path.join(SERVER_PLUGINS_DIR, name, "plugin.json");
  if (!fs.existsSync(manifestPath)) return null;
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  manifest.enabled = enabled === true;
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", { mode: 0o600 });
  clearPluginCaches();
  return { name, enabled: manifest.enabled };
}
