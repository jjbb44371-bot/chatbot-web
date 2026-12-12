"use strict";
/* ===== Vòng lặp agent (ReAct) tự viết cho coding-agent =====
   model -> tool_calls -> quyền (allow/ask/deny) -> thực thi công cụ ->
   quan sát kết quả -> lặp lại, cho đến câu trả lời cuối.
   Có: giới hạn vòng lặp, chống lặp vô hạn (doom loop), cắt ngữ cảnh cũ,
   lượt ép trả lời cuối khi hết lượt, và cổng duyệt tương tác qua SSE. */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
import path from "node:path";
import crypto from "node:crypto";
import { callChatNonStream, extractToolCalls, stripToolMarkup, parseToolArgs } from "../services/llm.js";
import { evaluatePermission, isPathOutsideWorkspace } from "./permissions.js";
import * as toolsMod from "./tools.js";
import { searchWeb, fetchWebPage, WEB_SEARCH_TOOL, WEB_FETCH_TOOL } from "../services/search.js";
import { buildCodingGuardrails } from "../security/guardrails.js";
import * as backgroundJobs from "../services/background-jobs.js";
import * as skillsMod from "../services/skills.js";
import * as mcpClient from "../services/mcp-client.js";
import * as browserSvc from "../services/browser.js";
import * as providersSvc from "../services/providers.js";
import { spawn as spawnChild } from "node:child_process";
import readlineMod from "node:readline";
const EXECUTE_RUNNER_PATH = path.join(__dirname, "..", "services", "execute-runner.js");

const MAX_MODEL_ROUNDS = 20;
const MAX_GOAL_ATTEMPTS = 3;

async function reviewGoal({ provider, apiKey, model, goal, finalText, signal }) {
  try {
    const res = await callChatNonStream({
      provider, apiKey, model, temperature: 0,
      messages: [
        { role: "system", content: "Bạn là người rà soát độc lập. Chỉ trả về JSON đúng dạng {achieved: true hoặc false, reason: lý do ngắn bằng tiếng Việt}. achieved=true chỉ khi báo cáo dưới đây chứng minh MỌI phần của mục tiêu đã đạt; còn nghi ngờ thì false." },
        { role: "user", content: `Mục tiêu:\n${goal}\n\nBáo cáo kết quả của lượt làm:\n${String(finalText || "").slice(0, 6000)}` },
      ],
      maxTokens: 400, signal,
    });
    if (!res.ok) return { achieved: false, reason: "Không gọi được lượt rà soát lúc này." };
    const txt = String(res.json?.choices?.[0]?.message?.content || "");
    const m = txt.match(/\{[\s\S]*\}/);
    if (m) {
      const j = JSON.parse(m[0]);
      return { achieved: j.achieved === true, reason: String(j.reason || "").slice(0, 500) };
    }
    return { achieved: false, reason: txt.slice(0, 300) };
  } catch {
    return { achieved: false, reason: "Lượt rà soát bị gián đoạn." };
  }
}
const MAX_TOOL_ROUNDS = 3;
const pendingApprovals = new Map();
const pendingQuestions = new Map();

function resolveQuestion(id, answer) {
  const entry = pendingQuestions.get(id);
  if (!entry) return false;
  pendingQuestions.delete(id);
  entry.resolve(typeof answer === "string" && answer.trim() ? answer.slice(0, 4000) : null);
  return true;
}
function waitQuestion(id, signal, timeoutMs = 10 * 60 * 1000) {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve(null);
    const onAbort = () => { if (pendingQuestions.delete(id)) resolve(null); };
    pendingQuestions.set(id, { resolve });
    signal?.addEventListener("abort", onAbort, { once: true });
    setTimeout(() => {
      if (pendingQuestions.delete(id)) {
        signal?.removeEventListener("abort", onAbort);
        resolve(null);
      }
    }, timeoutMs);
  });
}

/* Model được coi là đọc được ảnh: các model thị giác đã kiểm chứng + họ tên có dấu hiệu vl/vision. */
const VISION_MODEL_HINTS = ["minimax-m3", "nemotron-3.5-super-vl", "inkling-2", "-vl-", "vision"];
function modelCanSeeImages(model) {
  const m = String(model || "").toLowerCase();
  return VISION_MODEL_HINTS.some((h) => m.includes(h));
}

function resolveApproval(id, approved) {
  const entry = pendingApprovals.get(id);
  if (!entry) return false;
  pendingApprovals.delete(id);
  entry.resolve(!!approved);
  return true;
}
function waitApproval(id, signal, timeoutMs = 5 * 60 * 1000) {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve(false);
    const onAbort = () => {
      if (pendingApprovals.delete(id)) resolve(false);
    };
    pendingApprovals.set(id, { resolve });
    signal?.addEventListener("abort", onAbort, { once: true });
    setTimeout(() => {
      if (pendingApprovals.delete(id)) {
        signal?.removeEventListener("abort", onAbort);
        resolve(false);
      }
    }, timeoutMs);
  });
}

const READ_TOOL = {
  type: "function",
  function: {
    name: "read",
    description: "Đọc một file trong workspace kèm số dòng, hoặc liệt kê một thư mục nếu path là thư mục. Dùng offset/limit để đọc từng trang khi file dài.",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string" },
        offset: { type: "number", description: "Dòng bắt đầu (1-based)" },
        limit: { type: "number", description: "Số dòng tối đa (mặc định 2000)" },
      },
      required: ["path"],
    },
  },
};
const GLOB_TOOL = {
  type: "function",
  function: {
    name: "glob",
    description: "Tìm các đường dẫn file khớp mẫu glob (ví dụ **/*.ts) trong workspace, trả về danh sách đường dẫn tương đối.",
    parameters: {
      type: "object",
      properties: {
        pattern: { type: "string", description: "Mẫu glob, ví dụ **/*.test.ts" },
        path: { type: "string", description: "Thư mục con để tìm trong đó (mặc định gốc workspace)" },
        hidden: { type: "boolean", description: "Có gồm cả file/thư mục ẩn (bắt đầu bằng .) hay không" },
        limit: { type: "number", description: "Số kết quả tối đa (mặc định 100)" },
      },
      required: ["pattern"],
    },
  },
};
const GREP_TOOL = {
  type: "function",
  function: {
    name: "grep",
    description: "Tìm kiếm nội dung trong các file của workspace, trả về path:số dòng:nội dung.",
    parameters: {
      type: "object",
      properties: {
        pattern: { type: "string", description: "Mẫu regex, hoặc chuỗi nguyên văn nếu literal=true" },
        path: { type: "string", description: "Thư mục con cần tìm (mặc định toàn workspace)" },
        include: { type: "string", description: "Chỉ tìm trong file khớp mẫu glob này, ví dụ *.ts hoặc src/**/*.test.ts" },
        literal: { type: "boolean", description: "true = tìm chuỗi nguyên văn, không phải regex" },
        caseSensitive: { type: "boolean", description: "true = phân biệt hoa thường (mặc định không phân biệt)" },
        limit: { type: "number", description: "Số dòng kết quả tối đa (mặc định 100)" },
      },
      required: ["pattern"],
    },
  },
};
const READ_TOOLS = [READ_TOOL, GLOB_TOOL, GREP_TOOL];
const EDIT_TOOLS = [
  {
    type: "function",
    function: {
      name: "edit",
      description: "Thay thế một đoạn văn bản trong file bằng newText. Mặc định oldText phải khớp đúng một lần duy nhất; đặt replaceAll=true để thay mọi vị trí khớp. Phải đọc file trước để lấy đúng oldText.",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string" },
          oldText: { type: "string" },
          newText: { type: "string" },
          replaceAll: { type: "boolean", description: "true = thay mọi vị trí khớp oldText" },
        },
        required: ["path", "oldText", "newText"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "write",
      description: "Tạo file mới hoặc ghi đè toàn bộ file. Chỉ dùng khi cần tạo file mới hoặc thay toàn bộ nội dung ngắn.",
      parameters: {
        type: "object",
        properties: { path: { type: "string" }, content: { type: "string" } },
        required: ["path", "content"],
      },
    },
  },
];
const SHELL_TOOL = {
  type: "function",
  function: {
    name: "shell",
    description: "Chạy lệnh trong workspace: kiểm tra (test, lint, check, git diff...), xoá file/thư mục theo yêu cầu người dùng (rm trong workspace — sẽ qua cổng duyệt theo chế độ quyền). Không dùng lệnh shell để sửa nội dung file — sửa file chỉ qua edit/write. Với lệnh chạy lâu (vài giây trở lên) hoặc khi người dùng muốn xem tiến trình trực tiếp, đặt background=true để nhận jobId ngay rồi theo dõi bằng shell_status; lệnh ngắn thì chạy chờ như thường.",
    parameters: {
      type: "object",
      properties: {
        command: { type: "string", description: "Tên chương trình, ví dụ npm" },
        args: { type: "array", items: { type: "string" }, description: "Danh sách tham số, ví dụ [\"test\"]" },
        workdir: { type: "string", description: "Thư mục con trong workspace để chạy lệnh (mặc định gốc workspace)" },
        timeout: { type: "number", description: "Thời gian chờ tối đa theo mili giây (mặc định 120000, tối đa 600000)" },
        background: { type: "boolean", description: "true = chạy nền, trả jobId ngay; xem tiến trình bằng shell_status, dừng bằng shell_kill, gửi dữ liệu tương tác bằng shell_write" },
        pty: { type: "boolean", description: "true (mặc định) = chạy dưới PTY thật: chương trình thấy terminal thật (isatty, màu sắc, tương tác qua stdin); output được làm sạch mã ANSI. Đặt false để chạy qua pipe như trước" },
      },
      required: ["command"],
    },
  },
};

const QUESTION_TOOL = {
  type: "function",
  function: {
    name: "question",
    description: "Hỏi người dùng một câu khi bạn thật sự cần họ chọn hướng đi (ví dụ chọn giữa hai cách làm có đánh đổi khác nhau). Hỏi ngắn gọn, kèm tối đa 4 lựa chọn cụ thể trong options; người dùng cũng có thể gõ câu trả lời tự do. Đừng lạm dụng: chỉ hỏi khi thiếu thông tin quyết định sẽ làm sai hướng.",
    parameters: {
      type: "object",
      properties: {
        question: { type: "string", description: "Câu hỏi gửi cho người dùng" },
        options: { type: "array", items: { type: "string" }, description: "Các lựa chọn ngắn gọn cho người dùng bấm chọn (tối đa 4)" },
      },
      required: ["question"],
    },
  },
};
const PATCH_TOOL = {
  type: "function",
  function: {
    name: "patch",
    description: "Áp một bản vá nhiều file trong một lần gọi. Định dạng:\n*** Begin Patch\n*** Add File: <đường dẫn>\n+dòng mới\n*** Update File: <đường dẫn>\n@@\n dòng ngữ cảnh\n-dòng cũ\n+dòng mới\n*** Delete File: <đường dẫn>\n*** End Patch\nMỗi file vẫn phải nằm trong workspace; bản vá sẽ được duyệt một lần trước khi ghi.",
    parameters: {
      type: "object",
      properties: { patch: { type: "string", description: "Toàn bộ nội dung bản vá theo định dạng trên" } },
      required: ["patch"],
    },
  },
};

const SHELL_JOB_TOOLS = [
  {
    type: "function",
    function: {
      name: "shell_status",
      description: "Xem trạng thái và output mới nhất của một lệnh shell đang chạy nền (theo jobId đã nhận).",
      parameters: { type: "object", properties: { jobId: { type: "string" } }, required: ["jobId"] },
    },
  },
  {
    type: "function",
    function: {
      name: "shell_kill",
      description: "Dừng một lệnh shell đang chạy nền (theo jobId). Chỉ dùng khi lệnh không còn cần thiết hoặc chạy quá lâu.",
      parameters: { type: "object", properties: { jobId: { type: "string" } }, required: ["jobId"] },
    },
  },
  {
    type: "function",
    function: {
      name: "shell_write",
      description: "Gửi dữ liệu vào stdin của một tiến trình shell đang chạy nền (theo jobId) — dùng để trả lời các câu hỏi tương tác của chương trình chạy dưới PTY. Kèm dấu xuống dòng trong input nếu chương trình chờ một dòng nhập.",
      parameters: {
        type: "object",
        properties: {
          jobId: { type: "string" },
          input: { type: "string", description: "Dữ liệu gửi vào stdin của tiến trình" },
        },
        required: ["jobId", "input"],
      },
    },
  },
];
const SUBAGENT_TOOL = {
  type: "function",
  function: {
    name: "subagent",
    description: "Mở một lượt agent con độc lập để làm một nhiệm vụ con khép kín, rồi trả kết quả tóm tắt về cho bạn. profile gồm build (được sửa), plan (chỉ phân tích), explore (chỉ tìm/đọc) và không cao hơn chế độ hiện tại. Dùng cho việc tách biệt rõ ràng như lập bản đồ thư mục hay rà soát một phần code; đừng dùng cho việc nhỏ làm ngay được. Tự chọn model cho việc con khi cần năng lực khác hẳn (ví dụ phân tích ảnh cần model thị giác): truyền model=<id trong danh sách model khả dụng ở ngữ cảnh hệ thống>; bỏ trống thì subagent dùng cùng model với bạn.",
    parameters: {
      type: "object",
      properties: {
        profile: { type: "string", enum: ["build", "plan", "explore"], description: "Chế độ của subagent" },
        task: { type: "string", description: "Mô tả nhiệm vụ con đầy đủ, tự chứa (subagent không thấy hội thoại này)" },
        model: { type: "string", description: "Tuỳ chọn: id model cho subagent khi việc con cần model khác (ví dụ model thị giác để phân tích ảnh). Chỉ dùng id trong danh sách model khả dụng ở ngữ cảnh hệ thống." },
      },
      required: ["profile", "task"],
    },
  },
};
const SKILL_TOOL = {
  type: "function",
  function: {
    name: "skill",
    description: "Nạp toàn bộ hướng dẫn của một skill theo id (danh sách skill có trong ngữ cảnh workspace). Dùng khi nhiệm vụ khớp với mô tả của skill. Id có thể là skill MCP dạng <server>:<skill>; với skill MCP có thể truyền thêm ref là đường dẫn file đi kèm để đọc file đó.",
    parameters: { type: "object", properties: { id: { type: "string", description: "Id của skill, ví dụ viet-hoa-code hoặc team:demo-skill" }, ref: { type: "string", description: "Chỉ cho skill MCP: đường dẫn file đi kèm cần đọc, ví dụ references/guide.md" } }, required: ["id"] },
  },
};

const WORKTREE_TOOLS = [
  {
    type: "function",
    function: {
      name: "worktree_create",
      description: "Tạo một git worktree mới tại .worktrees/<name> từ HEAD hiện tại của workspace (chỉ khi workspace là git repo). Dùng khi cần làm việc song song tách biệt.",
      parameters: { type: "object", properties: { name: { type: "string", description: "Tên ngắn gồm chữ/số/dấu . _ -, ví dụ tinh-chinh-login" } }, required: ["name"] },
    },
  },
  {
    type: "function",
    function: {
      name: "worktree_list",
      description: "Liệt kê các git worktree của workspace.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "worktree_remove",
      description: "Xoá một git worktree theo tên. Cần duyệt; đặt force=true khi chắc chắn muốn xoá kể cả khi còn thay đổi chưa commit.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string" },
          force: { type: "boolean", description: "true = xoá bắt buộc kể cả khi còn thay đổi chưa commit (chỉ chạy sau khi đã duyệt)" },
        },
        required: ["name"],
      },
    },
  },
];

const EXECUTE_TOOL = {
  type: "function",
  function: {
    name: "execute",
    description: "Chạy một đoạn JavaScript (thân hàm async) gọi các công cụ qua đối tượng tools: tools.read/glob/grep/edit/write/patch/shell/websearch/webfetch (mỗi hàm nhận object tham số giống công cụ tương ứng và trả về chuỗi kết quả). Dùng để chạy nhiều bước lặp/chọn lọc mà không nạp từng kết quả trung gian vào ngữ cảnh. Mẫu: const files = await tools.glob({pattern: '**/*.js'}); return files.split('\\n').length;  Không có require/process/fs/mạng trực tiếp; giá trị return là kết quả. Mọi lời gọi tools.* bên trong vẫn qua cổng quyền và duyệt như thường.",
    parameters: {
      type: "object",
      properties: {
        code: { type: "string", description: "Thân hàm async bằng JavaScript dùng đối tượng tools" },
        timeout: { type: "number", description: "Thời gian chờ tối đa theo mili giây (mặc định 120000, tối đa 300000)" },
      },
      required: ["code"],
    },
  },
};

function toolsForProfile(profile, depth = 0) {
  const base = [...READ_TOOLS, WEB_SEARCH_TOOL, WEB_FETCH_TOOL, QUESTION_TOOL, SKILL_TOOL, ...browserSvc.BROWSER_TOOLS];
  if (depth === 0) base.push(SUBAGENT_TOOL);
  if (profile === "build") base.push(...EDIT_TOOLS, SHELL_TOOL, PATCH_TOOL, ...SHELL_JOB_TOOLS, ...WORKTREE_TOOLS, EXECUTE_TOOL);
  return base;
}

function buildWorkspaceContext(rootReal) {
  const lines = [`Workspace: ${rootReal}`];
  // Cây thư mục 2 cấp đầu (bỏ thư mục nặng)
  const SKIP = new Set(["node_modules", ".git", "data", "dist", "build", ".next"]);
  const tree = [];
  const walk = (dir, relPrefix, depth) => {
    if (depth > 2 || tree.length >= 200) return;
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => (a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name) : a.isDirectory() ? -1 : 1));
    for (const e of entries) {
      if (SKIP.has(e.name)) continue;
      const rel = relPrefix ? `${relPrefix}/${e.name}` : e.name;
      tree.push(e.isDirectory() ? `${rel}/` : rel);
      if (tree.length >= 200) return;
      if (e.isDirectory()) walk(path.join(dir, e.name), rel, depth + 1);
    }
  };
  walk(rootReal, "", 0);
  if (tree.length) lines.push("\nCấu trúc workspace (2 cấp đầu):\n" + tree.join("\n"));
  // AGENTS.md của dự án đích
  try {
    const agentsPath = path.join(rootReal, "AGENTS.md");
    if (fs.existsSync(agentsPath)) {
      const txt = fs.readFileSync(agentsPath, "utf8").slice(0, 4000);
      if (txt.trim()) lines.push(`\nHướng dẫn dự án trong AGENTS.md của workspace:\n${txt}`);
    }
  } catch {}
  // Scripts có sẵn trong package.json
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(rootReal, "package.json"), "utf8"));
    const scripts = Object.keys(pkg.scripts || {});
    if (scripts.length) lines.push(`\nScripts npm có sẵn: ${scripts.join(", ")}`);
  } catch {}
  try {
    const skills = skillsMod.advertisedSkills(skillsMod.discoverSkills(rootReal));
    if (skills.length)
      lines.push("\nSkills sẵn có (dùng công cụ skill với id tương ứng để nạp hướng dẫn khi phù hợp):\n" +
        skills.map((s) => `- ${s.id}${s.name && s.name !== s.id ? ` (${s.name})` : ""}: ${s.description}`).join("\n"));
  } catch {}
  return lines.join("\n");
}

/* Cắt gọn kết quả công cụ cũ khi ngữ cảnh phình to: giữ nguyên 4 kết quả gần nhất,
   các kết quả cũ hơn cắt còn 600 ký tự đầu. */
function trimHistoryForModel(messages) {
  const toolIdx = messages.map((m, i) => (m.role === "tool" ? i : -1)).filter((i) => i >= 0);
  const keepFrom = toolIdx.length > 4 ? toolIdx[toolIdx.length - 4] : Infinity;
  return messages.map((m, i) =>
    m.role === "tool" && i < keepFrom ? { ...m, content: String(m.content).slice(0, 600) } : m);
}

function summarizeArgs(toolName, args) {
  if (mcpClient.isMcpTool(toolName)) {
    try { return JSON.stringify(args || {}).slice(0, 200); } catch { return toolName; }
  }
  if (toolName === "patch") {
    const n = (String(args?.patch || "").match(/\*\*\* (?:Add|Update|Delete) File:/g) || []).length;
    return `${n} file`;
  }
  if (toolName === "question") return String(args?.question || "").slice(0, 200);
  if (toolName === "execute") return String(args?.code || "").split("\n")[0].slice(0, 120);
  if (toolName === "browser_open") return String(args?.url || "") + (args?.engine && args.engine !== "auto" ? ` [engine: ${args.engine}]` : "");
  if (toolName === "browser_act") return `${args?.action || ""} ${args?.ref || ""}`.trim();
  if (toolName === "browser_snapshot" || toolName === "browser_screenshot" || toolName === "browser_close") return String(args?.pageId || "*");
  if (toolName === "subagent") return `${args?.profile || ""}: ${String(args?.task || "").slice(0, 120)}`;
  if (toolName === "skill") return String(args?.id || "");
  if (toolName === "shell_status" || toolName === "shell_kill" || toolName === "shell_write") return String(args?.jobId || "");
  if (toolName === "shell")
    return [args?.command, ...(Array.isArray(args?.args) ? args.args : [])].filter(Boolean).join(" ");
  return String(args?.path || args?.query || args?.url || args?.pattern || "").slice(0, 200);
}

/**
 * Chạy một lượt nhiệm vụ của agent cho tới câu trả lời cuối.
 * emit(event): phát sự kiện ra SSE/DB phía máy chủ (tool.update, approval.request, ...).
 */

/* Cầu nối cho execute: áp cổng quyền cho từng lời gọi tools.* từ đoạn code của model. */
async function executeBridgeCall(name, args, ctx) {
  const { emit, signal, profile, permissionMode, workspaceRoot, undoSink } = ctx;
  let preview = null;
  let diff = null;
  try {
    if (name === "edit" || name === "write") { preview = toolsMod.previewEdit(workspaceRoot, name, args); diff = preview.diff; }
    else if (name === "patch") { preview = toolsMod.previewPatch(workspaceRoot, String(args.patch || "")); diff = preview.diff; }
  } catch (e) { return `Lỗi: ${e.message}`; }
  const perm = evaluatePermission(name, args, { profile, mode: permissionMode, workspaceRoot });
  if (perm.effect === "deny") return `Bị chặn bởi quyền: ${perm.reason || "không được phép"}`;
  if (perm.effect === "ask") {
    const approvalId = crypto.randomUUID();
    emit({
      type: "approval.request", approvalId, toolName: `execute→${name}`,
      argsSummary: summarizeArgs(name, args), diff: diff || undefined,
      command: name === "shell" ? summarizeArgs(name, args) : undefined,
      reason: perm.reason || "",
    });
    const approved = await waitApproval(approvalId, signal);
    emit({ type: "approval.resolved", approvalId, decision: approved ? "allow" : "deny" });
    if (!approved) return "Người dùng đã từ chối thực thi này trong đoạn code.";
  }
  try {
    if (name === "edit" || name === "write") {
      const before = fs.existsSync(preview.absPath) ? fs.readFileSync(preview.absPath, "utf8") : null;
      const text = toolsMod.executeEdit(preview);
      if (undoSink) undoSink.push({ path: preview.rel, before, after: preview.newContent });
      return text;
    }
    if (name === "patch") {
      const text = toolsMod.executePatch(preview);
      if (undoSink) for (const f of preview.files) undoSink.push({ path: f.rel, before: f.before, after: f.after });
      return text;
    }
    if (name === "websearch") return JSON.stringify(await searchWeb(String(args.query || "")));
    if (name === "webfetch") return JSON.stringify(await fetchWebPage(String(args.url || ""), { format: args.format, timeout: args.timeout }));
    if (name === "shell") return await toolsMod.runCommand(workspaceRoot, args);
    return await toolsMod.executeReadTool(name, args, workspaceRoot, {
      allowExternal: isPathOutsideWorkspace(args?.path || ".", workspaceRoot),
    });
  } catch (e) {
    return `Lỗi: ${e.message}`;
  }
}

function runExecuteCode({ code, timeout, emit, signal, profile, permissionMode, workspaceRoot, undoSink }) {
  const timeoutMs = Math.min(300000, Math.max(1000, Math.floor(Number(timeout) || 120000)));
  return new Promise((resolve) => {
    const child = spawnChild(process.execPath, ["--max-old-space-size=128", EXECUTE_RUNNER_PATH], {
      env: { PATH: process.env.PATH || "", NODE_NO_WARNINGS: "1" },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let settled = false;
    const finish = (text, isError) => {
      if (settled) return;
      settled = true;
      try { child.kill("SIGKILL"); } catch {}
      resolve({ text, isError: !!isError });
    };
    const timer = setTimeout(() => finish("Đoạn code chạy quá thời gian cho phép và đã bị dừng.", true), timeoutMs);
    timer.unref?.();
    const done = (v, isError) => { clearTimeout(timer); finish(v, isError); };
    child.on("error", (e) => done(`Lỗi khởi chạy execute: ${e.message}`, true));
    child.on("exit", (c) => { if (!settled) done(`Tiến trình execute kết thúc sớm (mã ${c}).`, true); });
    const rl = readlineMod.createInterface({ input: child.stdout, terminal: false });
    rl.on("line", async (line) => {
      let msg;
      try { msg = JSON.parse(line); } catch { return; }
      if (msg.type === "call") {
        const text = await executeBridgeCall(String(msg.name || ""), msg.args || {}, { emit, signal, profile, permissionMode, workspaceRoot, undoSink }).catch((e) => `Lỗi: ${e.message}`);
        try { child.stdin.write(JSON.stringify({ type: "result", id: msg.id, text }) + "\n"); } catch {}
      } else if (msg.type === "done") {
        const logs = Array.isArray(msg.logs) && msg.logs.length ? `\nconsole.log:\n${msg.logs.join("\n")}` : "";
        done(`Kết quả: ${msg.result === null || msg.result === undefined ? "(không có giá trị trả về)" : msg.result}${logs}`.slice(0, 16000), false);
      } else if (msg.type === "error") {
        const logs = Array.isArray(msg.logs) && msg.logs.length ? `\nconsole.log:\n${msg.logs.join("\n")}` : "";
        done(`Đoạn code báo lỗi: ${msg.message}${logs}`.slice(0, 16000), true);
      }
    });
    child.stdin.write(JSON.stringify({ type: "init", code: String(code || "") }) + "\n");
    if (signal) {
      const onAbort = () => done("Đã dừng theo yêu cầu của người dùng.", true);
      if (signal.aborted) onAbort();
      else signal.addEventListener("abort", onAbort, { once: true });
    }
  });
}

function describeToolCall(toolName, args) {
  const pathOf = () => String(args?.path || "").slice(0, 80);
  switch (toolName) {
    case "read": return `đọc ${pathOf() || "file"}`;
    case "glob": return `tìm file theo mẫu ${String(args?.pattern || "").slice(0, 60)}`;
    case "grep": return `tìm "${String(args?.pattern || "").slice(0, 40)}" trong mã nguồn`;
    case "edit": return `sửa ${pathOf()}`;
    case "write": return `ghi file ${pathOf()}`;
    case "patch": return "áp bản vá nhiều file";
    case "shell": return `chạy lệnh ${summarizeArgs(toolName, args)}`;
    case "websearch": return `tìm kiếm trên web: ${String(args?.query || "").slice(0, 60)}`;
    case "webfetch": return `mở trang ${String(args?.url || "").slice(0, 80)}`;
    case "question": return "hỏi bạn một câu";
    case "skill": return `nạp kỹ năng ${String(args?.id || "")}`;
    case "subagent": return `giao việc con cho subagent (${args?.profile || "explore"})`;
    case "execute": return "chạy đoạn code điều phối công cụ";
    case "browser_open": return `mở trang bằng trình duyệt: ${String(args?.url || "").slice(0, 80)}`;
    case "browser_act": return `thao tác trên trang (${args?.action || ""})`;
    case "browser_snapshot": return "chụp lại cấu trúc trang";
    case "browser_screenshot": return "chụp ảnh màn hình trang";
    case "browser_close": return "đóng trang trình duyệt";
    case "worktree_create": return `tạo worktree ${args?.name || ""}`;
    case "worktree_list": return "liệt kê worktree";
    case "worktree_remove": return `xoá worktree ${args?.name || ""}`;
    case "shell_status": return "xem tiến trình nền";
    case "shell_kill": return "dừng tiến trình nền";
    case "shell_write": return "gửi dữ liệu vào tiến trình nền";
    default: return toolName;
  }
}

/* Câu cập nhật dự phòng khi model không viết chữ kèm lời gọi công cụ: vòng
   lặp tự nói một câu ngắn dựa trên các công cụ sắp gọi để người dùng không
   phải nhìn màn hình im lặng (câu này chỉ hiển thị trực tiếp, không lưu
   vào lịch sử hội thoại). */
function narrationForToolCalls(toolCalls) {
  const phrases = [];
  for (const tc of toolCalls.slice(0, 3)) {
    const name = tc.function?.name || "";
    let args = {};
    try { args = parseToolArgs(tc); } catch {}
    phrases.push(describeToolCall(name, args));
  }
  return phrases.length ? `Tôi sẽ ${phrases.join(", ")}.` : "";
}

async function runAgent({ provider, apiKey, model, workspaceRoot, profile, permissionMode, systemPrompt, messages, emit, signal, userId = 0, depth = 0, goal = null, visionFallback = null, allowedModelIds = [] }) {
  // Cặp provider/model có thể thay đổi trong lượt (vd chuyển sang model thị
  // giác dự phòng khi đọc ảnh); mọi lượt gọi model đều dùng cặp hiện tại.
  let currentProvider = provider;
  let currentModel = model;
  const tools = [...toolsForProfile(profile, depth)];
  try { tools.push(...await mcpClient.getToolDefinitions()); } catch {}
  let finalText = null;
  let goalAttempt = 0;
  let goalAchieved = false;
  // Công cụ được skill đã nạp cho phép dùng trực tiếp (allowed-tools): bỏ qua
  // bước hỏi duyệt trong lượt chạy này đối với đúng các công cụ đó.
  const preApprovedTools = new Set();
  let toolsDisabled = false;
  let doomKey = null;
  let doomCount = 0;

  const callModel = (withTools, msgs) => callChatNonStream({
    provider: currentProvider, apiKey, model: currentModel, messages: msgs,
    tools: withTools ? tools : undefined,
    toolChoice: "auto",
    maxTokens: 8192, temperature: 0.3, signal,
  });

  for (let round = 0; round < MAX_MODEL_ROUNDS && finalText === null; round++) {
    let res;
    try {
      res = await callModel(!toolsDisabled, trimHistoryForModel(messages));
    } catch (e) {
      if (e?.name === "AbortError") throw e;
      const err = new Error(e.message); err.status = 502; throw err;
    }
    if (!res.ok) {
      if (res.status === 400 && round === 0 && !toolsDisabled) {
        toolsDisabled = true; // model không hỗ trợ tools: thử lại không tools ở vòng sau
        continue;
      }
      const err = new Error("upstream"); err.status = res.status; err.body = res.text; throw err;
    }
    const msg = res.json?.choices?.[0]?.message;
    const toolCalls = extractToolCalls(msg || {});

    if (!toolCalls.length) {
      finalText = stripToolMarkup(msg?.content || "");
      if (goal && goalAttempt < MAX_GOAL_ATTEMPTS) {
        goalAttempt++;
        const review = await reviewGoal({ provider: currentProvider, apiKey, model: currentModel, goal, finalText, signal });
        goalAchieved = review.achieved;
        emit({ type: "goal.review", goal, verdict: review.achieved ? "achieved" : "not_yet", reason: review.reason, attempt: goalAttempt });
        if (review.achieved) {
          finalText += `\n\n(Mục tiêu đã được xác nhận đạt.)`;
          break;
        }
        if (goalAttempt >= MAX_GOAL_ATTEMPTS) break;
        messages.push({ role: "user", content: `Mục tiêu vẫn chưa đạt. Phần còn thiếu theo lượt rà soát: ${review.reason || "chưa rõ"}. Hãy tiếp tục làm phần còn thiếu ngay bây giờ (đừng lặp lại phần đã đạt), rồi kết thúc bằng báo cáo ngắn gọn gồm những gì đã bổ sung và kết quả kiểm tra.` });
        finalText = null;
        continue;
      }
      break;
    }

    // Chống lặp vô hạn: cùng một cụm tool-call giống hệt lặp lại nhiều lần
    const sig = JSON.stringify(toolCalls.map((c) => [c.function?.name, c.function?.arguments]));
    doomCount = sig === doomKey ? doomCount + 1 : 0;
    doomKey = sig;
    if (doomCount >= 3) {
      emit({ type: "tool.error", message: "Agent lặp lại cùng một thao tác nhiều lần nên đã dừng để tránh lặp vô hạn. Bạn hãy mô tả lại nhiệm vụ rõ hơn hoặc thử lại." });
      break;
    }

    messages.push(msg?.tool_calls?.length ? msg : { role: "assistant", content: "", tool_calls: toolCalls });

    // Phần chữ model viết kèm lời gọi công cụ là câu cập nhật cho người dùng
    // trong lúc làm việc: phát ra và lưu vào phiên (như các phần text/tool
    // xen kẽ trong một phiên của OpenCode), thay vì im lặng chờ tới cuối.
    // Model không viết chữ kèm thì vòng lặp tự nói một câu ngắn (không lưu).
    const modelText = stripToolMarkup(msg?.content || "").trim();
    if (modelText) {
      emit({ type: "text.delta", text: modelText + "\n\n", persist: true });
    } else {
      const fallbackText = narrationForToolCalls(toolCalls);
      if (fallbackText) emit({ type: "text.delta", text: fallbackText + "\n\n" });
    }

    for (const tc of toolCalls) {
      const toolName = tc.function?.name || "";
      const args = parseToolArgs(tc);
      const partId = `part_${crypto.randomUUID()}`;
      const partBase = { id: partId, kind: "tool", toolName, status: "running", argsSummary: summarizeArgs(toolName, args) };
      emit({ type: "tool.update", part: partBase });

      let resultText = "", status = "completed", diff = null, preview = null, previewError = null, undoFiles = null, toolJobId = null;
      if (toolName === "edit" || toolName === "write") {
        try { preview = toolsMod.previewEdit(workspaceRoot, toolName, args); diff = preview.diff; }
        catch (e) { previewError = e.message; }
      } else if (toolName === "patch") {
        try { preview = toolsMod.previewPatch(workspaceRoot, String(args.patch || "")); diff = preview.diff; }
        catch (e) { previewError = e.message; }
      }

      if (previewError) {
        resultText = `Lỗi: ${previewError}`;
        status = "error";
      } else {
        let perm = mcpClient.isMcpTool(toolName)
          ? (mcpClient.permissionFor(toolName, permissionMode) || { effect: "deny", reason: "Công cụ MCP không khả dụng", resource: toolName })
          : evaluatePermission(toolName, args, { profile, mode: permissionMode, workspaceRoot });
        if (perm.effect === "ask" && (preApprovedTools.has(toolName) || preApprovedTools.has("*")))
          perm = { ...perm, effect: "allow" };
        if (perm.effect === "deny") {
          resultText = `Bị chặn bởi quyền: ${perm.reason || "không được phép"}`;
          status = "error";
        } else {
          let approved = true;
          if (perm.effect === "ask") {
            const approvalId = crypto.randomUUID();
            emit({
              type: "approval.request", approvalId, toolName,
              argsSummary: summarizeArgs(toolName, args),
              diff: diff || undefined,
              command: toolName === "shell" ? summarizeArgs(toolName, args) : undefined,
              reason: perm.reason || "",
            });
            approved = await waitApproval(approvalId, signal);
            emit({ type: "approval.resolved", approvalId, decision: approved ? "allow" : "deny" });
          }
          if (!approved) {
            resultText = "Người dùng đã từ chối thực thi này. Hãy tiếp tục với thông tin khác mà không lặp lại thao tác đã bị từ chối.";
            status = "error";
          } else {
            // Chụp trạng thái trước khi sửa để /undo khôi phục được (chỉ lưu file nhỏ vừa phải)
            try {
              const entries = toolName === "patch" && preview?.files ? preview.files
                : (toolName === "edit" || toolName === "write") && preview ? [{ rel: preview.rel, absPath: preview.absPath, after: preview.newContent }]
                : null;
              if (entries) {
                undoFiles = entries.map((f) => ({
                  path: f.rel,
                  before: f.kind === "add" ? null : (fs.existsSync(f.absPath) ? fs.readFileSync(f.absPath, "utf8") : null),
                  after: f.kind === "delete" ? null : f.after,
                }));
                if (undoFiles.some((f) => (typeof f.before === "string" && f.before.length > 30000) || (typeof f.after === "string" && f.after.length > 30000)))
                  undoFiles = null;
              }
            } catch { undoFiles = null; }
            try {
              if (toolName === "question") {
                const questionId = crypto.randomUUID();
                const options = Array.isArray(args.options) ? args.options.map(String).slice(0, 4) : [];
                emit({ type: "question.request", questionId, question: String(args.question || ""), options });
                const answer = await waitQuestion(questionId, signal);
                emit({ type: "question.resolved", questionId, question: String(args.question || ""), options, answer: answer || "" });
                if (answer) resultText = `Người dùng trả lời: ${answer}`;
                else { resultText = "Người dùng chưa trả lời (hết thời gian chờ hoặc đã dừng). Hãy tự quyết định phương án hợp lý nhất và nêu rõ giả định đó trong câu trả lời cuối."; status = "error"; }
              }
              else if (toolName === "execute") {
                const sink = [];
                const r = await runExecuteCode({ code: String(args.code || ""), timeout: args.timeout, emit, signal, profile, permissionMode, workspaceRoot, undoSink: sink });
                resultText = r.text;
                if (r.isError) status = "error";
                if (sink.length && status !== "error") {
                  const ok = sink.filter((f) => !(typeof f.before === "string" && f.before.length > 30000) && !(typeof f.after === "string" && f.after.length > 30000));
                  if (ok.length === sink.length) undoFiles = sink;
                }
              }
              else if (toolName === "browser_open") resultText = await browserSvc.browserOpen(String(args.url || ""), args.engine);
              else if (toolName === "browser_snapshot") resultText = await browserSvc.browserSnapshot(String(args.pageId || ""));
              else if (toolName === "browser_act") resultText = await browserSvc.browserAct(args);
              else if (toolName === "browser_screenshot") resultText = await browserSvc.browserScreenshot(args, workspaceRoot);
              else if (toolName === "browser_close") resultText = await browserSvc.browserClose(args);
              else if (mcpClient.isMcpTool(toolName)) resultText = await mcpClient.callMcpTool(toolName, args);
              else if (toolName === "worktree_create") resultText = await toolsMod.worktreeCreate(workspaceRoot, args);
              else if (toolName === "worktree_list") resultText = await toolsMod.worktreeList(workspaceRoot);
              else if (toolName === "worktree_remove") resultText = await toolsMod.worktreeRemove(workspaceRoot, args);
              else if (toolName === "skill") {
                const skillId = String(args.id || "");
                if (skillId.includes(":")) {
                  resultText = await mcpClient.readMcpSkill(skillId, args.ref ? String(args.ref) : undefined);
                } else {
                  resultText = skillsMod.readSkill(workspaceRoot, skillId);
                  const meta = skillsMod.findSkill(workspaceRoot, skillId);
                  if (meta?.allowedTools?.length) {
                    for (const tok of meta.allowedTools) {
                      const base = String(tok).split("(")[0].trim().toLowerCase();
                      if (base) preApprovedTools.add(base === "*" ? "*" : base);
                    }
                  }
                }
              }
              else if (toolName === "shell_status") {
                const job = backgroundJobs.getJob(String(args.jobId || ""), userId);
                resultText = job ? JSON.stringify(backgroundJobs.publicJob(job)) : `Không tìm thấy job nền: ${args.jobId}`;
              }
              else if (toolName === "shell_write") {
                const job = backgroundJobs.writeJobInput(String(args.jobId || ""), userId, String(args.input ?? ""));
                resultText = job ? `Đã gửi dữ liệu vào job ${job.id}. Trạng thái: ${job.status}` : `Không tìm thấy job nền: ${args.jobId}`;
              }
              else if (toolName === "shell_kill") {
                const job = backgroundJobs.killJob(String(args.jobId || ""), userId);
                resultText = job ? `Đã gửi lệnh dừng. Trạng thái job: ${job.status}` : `Không tìm thấy job nền: ${args.jobId}`;
              }
              else if (toolName === "subagent") {
                if (depth > 0) {
                  resultText = "Subagent không mở thêm subagent (độ sâu tối đa là 1).";
                  status = "error";
                } else {
                  const subProfile = ["build", "plan", "explore"].includes(args?.profile) ? args.profile : "explore";
                  const subInstructions = {
                    build: "Build mode: you may edit files and run check commands within the permission granted for each operation.",
                    plan: "Plan mode: analyze and propose a plan only; do not edit files or run state-changing commands.",
                    explore: "Explore mode: search and read only, to answer questions about the codebase; do not edit files or run commands.",
                  };
                  const subEmit = (ev) => {
                    try {
                      if (ev.type === "tool.update" && ev.part) emit({ ...ev, part: { ...ev.part, subagent: subProfile } });
                      else emit(ev);
                    } catch {}
                  };
                  // AI tự chọn model cho việc con khi cần năng lực khác (vd model thị giác):
                  let subProvider = currentProvider;
                  let subModel = currentModel;
                  let usedModelNote = "";
                  if (args.model && String(args.model) !== "auto") {
                    const resolvedSub = await providersSvc.resolveProvider(String(args.model)).catch(() => null);
                    const okSub = resolvedSub && (!allowedModelIds.length || allowedModelIds.includes(resolvedSub.encodedId) || allowedModelIds.includes(resolvedSub.modelId));
                    if (okSub) {
                      subProvider = resolvedSub.provider;
                      subModel = resolvedSub.modelId;
                      usedModelNote = resolvedSub.encodedId;
                    }
                  }
                  const sub = await runAgent({
                    provider: subProvider, apiKey, model: subModel, workspaceRoot, profile: subProfile, permissionMode,
                    messages: [
                      { role: "system", content: [buildCodingGuardrails(), buildWorkspaceContext(workspaceRoot), subInstructions[subProfile], "Bạn là subagent được mở để làm đúng nhiệm vụ con dưới đây. Kết quả cuối chỉ gồm phần tóm tắt dành cho lượt chính — viết gọn, nêu file/đã kiểm tra gì, không lời chào."].filter(Boolean).join("\n\n") },
                      { role: "user", content: String(args?.task || "") },
                    ],
                    emit: subEmit, signal, userId, depth: depth + 1, goal: null, visionFallback, allowedModelIds,
                  });
                  resultText = `Kết quả từ subagent (${subProfile}${usedModelNote ? ", model " + usedModelNote : ""}):\n${sub.finalText}`;
                }
              }
              else if (toolName === "websearch") resultText = JSON.stringify(await searchWeb(String(args.query || "")));
              else if (toolName === "webfetch") resultText = JSON.stringify(await fetchWebPage(String(args.url || ""), { format: args.format, timeout: args.timeout }));
              else if (toolName === "edit" || toolName === "write") resultText = toolsMod.executeEdit(preview);
              else if (toolName === "patch") resultText = toolsMod.executePatch(preview);
              else if (toolName === "shell") {
                if (args?.background === true || args?.background === "true") {
                  const job = backgroundJobs.startJob({
                    userId, workspaceRoot,
                    command: args.command, args: args.args, workdir: args.workdir, timeout: args.timeout, pty: args.pty,
                  });
                  toolJobId = job.id;
                  resultText = `Lệnh đang chạy nền. jobId: ${job.id}. Dùng shell_status để xem output, shell_kill để dừng nếu cần.`;
                } else resultText = await toolsMod.runCommand(workspaceRoot, args);
              }
              else resultText = await toolsMod.executeReadTool(toolName, args, workspaceRoot, {
                // Tới được đây nghĩa là đã được phép chạy (allow luôn hoặc ask vừa duyệt):
                // cho đọc đường dẫn ngoài workspace đã xét ở bước quyền.
                allowExternal: isPathOutsideWorkspace(args?.path || ".", workspaceRoot),
              });
            } catch (e) {
              resultText = `Lỗi: ${e.message}`;
              status = "error";
            }
          }
          if (undoFiles && status !== "error") {
            try { emit({ type: "undo.snapshot", files: undoFiles }); } catch {}
          }
        }
      }

      // Ảnh đọc bằng công cụ read: đưa thành phần hình cho model thị giác ở lượt kế tiếp
      let imagePart = null;
      if (typeof resultText === "string" && resultText.startsWith("__CODING_IMAGE__:")) {
        const m = resultText.match(/^__CODING_IMAGE__:([^:]+):([\s\S]+)$/);
        if (m && !modelCanSeeImages(currentModel) && visionFallback?.provider && visionFallback?.modelId) {
          currentProvider = visionFallback.provider;
          currentModel = visionFallback.modelId;
        }
        if (m && modelCanSeeImages(currentModel)) {
          imagePart = { mime: m[1], b64: m[2], path: String(args.path || "") };
          resultText = `Đã đọc ảnh ${args.path} — ảnh đính kèm ngay sau kết quả này để bạn quan sát.`;
        } else {
          resultText = `File ảnh ${args.path} tồn tại nhưng model hiện tại (${currentModel}) không đọc được ảnh trực tiếp. Hãy nói rõ giới hạn này với người dùng thay vì đoán nội dung ảnh.`;
        }
      }
      messages.push({ role: "tool", tool_call_id: tc.id, content: resultText.slice(0, 12000) });
      if (imagePart) {
        messages.push({
          role: "user",
          content: [
            { type: "text", text: `Ảnh trong file ${imagePart.path} (hãy quan sát và dùng cho nhiệm vụ):` },
            { type: "image_url", image_url: { url: `data:${imagePart.mime};base64,${imagePart.b64}` } },
          ],
        });
      }
      emit({
        type: "tool.update",
        part: { ...partBase, status, output: resultText.slice(0, 8000), ...(diff ? { diff } : {}), ...(toolJobId ? { jobId: toolJobId } : {}) },
      });
    }
  }

  if (finalText === null) {
    // Hết lượt: ép trả lời bằng một lượt gọi thường dựa trên toàn bộ ngữ cảnh đã có
    const finalMessages = [...messages, {
      role: "system",
      content: "Hãy trả lời câu hỏi của người dùng ngay bây giờ dựa trên toàn bộ ngữ cảnh và kết quả công cụ đã có. Không gọi thêm công cụ, không xuất bất kỳ cú pháp tool_call nào.",
    }];
    const res = await callChatNonStream({
      provider: currentProvider, apiKey, model: currentModel, messages: trimHistoryForModel(finalMessages),
      maxTokens: 8192, temperature: 0.3, signal,
    });
    if (!res.ok) {
      const err = new Error("upstream"); err.status = res.status; err.body = res.text; throw err;
    }
    finalText = stripToolMarkup(res.json?.choices?.[0]?.message?.content || "");
  }
  if (goal && !goalAchieved) {
    try { emit({ type: "goal.review", goal, verdict: "not_yet", reason: "Chưa xác nhận đạt trong số lượt cho phép; mục tiêu vẫn giữ cho các lượt sau.", attempt: goalAttempt }); } catch {}
  }
  if (!finalText.trim())
    finalText = "Mình chưa hoàn thành được nhiệm vụ này trong số lượt cho phép. Bạn hãy mô tả lại ngắn gọn hơn hoặc chia nhỏ nhiệm vụ rồi thử lại nhé.";
  return { finalText };
}

export { runAgent, resolveApproval, resolveQuestion, buildWorkspaceContext, toolsForProfile, modelCanSeeImages };
