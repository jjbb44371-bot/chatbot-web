"use strict";
import path from "node:path";
/* ===== Engine quyền cho coding agent =====
   Học theo mô hình rule allow/ask/deny của OpenCode và tách bạch
   sandbox/approval của Codex, rút gọn cho ba chế độ người dùng chọn:
   - "ask":    hỏi trước khi sửa file / chạy lệnh
   - "auto":   tự động trong workspace + allowlist lệnh kiểm tra, lệnh lạ phải hỏi
   - "accept": tự động toàn bộ (có cảnh báo nguy hiểm trên UI)
   Lớp chặn cứng (hard policies) áp dụng ở MỌI chế độ, kể cả "accept":
   file bí mật và các lệnh hủy diệt/xâm phạm hệ thống.
   Riêng việc ĐỌC ra ngoài workspace: chế độ hỏi/auto sẽ hiện thẻ duyệt trên
   giao diện thay vì từ chối thẳng; chế độ "accept" đọc luôn không hỏi. */

const HARD_DENY_COMMANDS = [
  { re: /\brm\s+(-[^\s]*r[^\s]*f|-[^\s]*f[^\s]*r|--recursive)[^\n]*\s(\/|\/\*|~|\$HOME)(\s|$)/i, reason: "Lệnh xoá toàn bộ hệ thống/thư mục gốc" },
  { re: /\brm\s+(-[^\s]*r[^\s]*f|-[^\s]*f[^\s]*r|--recursive)[^\n]*\s+\/(etc|usr|bin|sbin|var|boot)(\/|$)/i, reason: "Lệnh xoá thư mục hệ thống" },
  { re: /\b(sudo|su|doas)\b/i, reason: "Lệnh yêu cầu quyền quản trị hệ thống" },
  { re: /\bchmod\s+(-R\s+)?777\b/i, reason: "Mở quyền ghi cho mọi người dùng" },
  { re: /\b(curl|wget)\b[^|]*\|\s*(sh|bash|zsh)\b/i, reason: "Tải script về chạy trực tiếp" },
  { re: /\bdd\b[^;]*\bof=/i, reason: "Ghi thô xuống thiết bị (dd)" },
  { re: /\b(mkfs|shutdown|reboot|halt|poweroff|init\s+0)\b/i, reason: "Thao tác phá huỷ hệ thống" },
  { re: />\s*\/(etc|usr|bin|sbin|var|boot)\//i, reason: "Ghi thẳng vào thư mục hệ thống" },
  { re: /:\s*\(\s*\)\s*\{/, reason: "Mẫu fork bomb" },
];

const ALLOW_COMMAND_PREFIXES = [
  "npm test", "npm run check", "npm run build", "npm run lint",
  "node --check", "node --test", "git status", "git diff", "git log", "git show",
  "ls", "pwd", "cat",
];

/* Lệnh xoá/phá huỷ trong workspace (kiểu OpenCode: qua shell nhưng bị cổng quyền soi):
   không chặn cứng như lệnh phá huỷ hệ thống — ở chế độ hỏi/auto sẽ hiện thẻ duyệt,
   chỉ chế độ chấp nhận tất cả mới chạy luôn. */
const DESTRUCTIVE_COMMANDS = [
  { re: /\brm\b/i, reason: "Lệnh xoá file/thư mục — cần bạn duyệt" },
  { re: /\bfind\b[^;|]*-delete\b/i, reason: "Lệnh xoá hàng loạt bằng find — cần bạn duyệt" },
  { re: /\bshred\b/i, reason: "Lệnh huỷ file không khôi phục được — cần bạn duyệt" },
];

function isSecretPath(relPath) {
  const parts = String(relPath || "").split(/[\\/]+/).filter(Boolean);
  const base = parts[parts.length - 1] || "";
  if (base === ".env.example") return false;
  if (/^\.env($|\.)/.test(base)) return true;
  if (["id_rsa", "id_ed25519", "credentials.json"].includes(base)) return true;
  return parts.some((p) => /^secrets?$/i.test(p));
}

function commandText(args) {
  const cmd = String(args?.command || "").trim();
  const extra = Array.isArray(args?.args) ? args.args.join(" ") : "";
  return `${cmd} ${extra}`.trim();
}

function commandHardDeny(cmdText) {
  for (const rule of HARD_DENY_COMMANDS)
    if (rule.re.test(cmdText)) return rule.reason;
  return null;
}

/* Chặn lệnh shell chạm ra ngoài workspace qua token đường dẫn tuyệt đối hoặc ../ —
   ở chế độ hỏi/auto sẽ chuyển thành HỎI DUYỆT (xem evaluatePermission), không từ chối thẳng. */
function commandPathOutsideWorkspace(cmdText, workspaceRoot) {
  if (!workspaceRoot) return null;
  for (const rawTok of String(cmdText || "").split(/\s+/).filter(Boolean)) {
    const tok = rawTok.replace(/^["']|["']$/g, "");
    if (!tok.includes("/") || tok.includes("://")) continue;
    const isAbs = tok.startsWith("/");
    const hasTraversal = tok.split("/").includes("..");
    if (!isAbs && !hasTraversal) continue;
    const abs = path.resolve(workspaceRoot, tok);
    if (abs !== workspaceRoot && !abs.startsWith(workspaceRoot + path.sep)) return tok;
  }
  return null;
}

function isPathOutsideWorkspace(p, workspaceRoot) {
  if (!workspaceRoot) return false;
  const abs = path.resolve(workspaceRoot, String(p || "."));
  return abs !== workspaceRoot && !abs.startsWith(workspaceRoot + path.sep);
}

/* Đọc ra ngoài workspace: HỎI DUYỆT ở chế độ hỏi/auto, đọc luôn ở chế độ accept.
   Trả về quyết định ask, hoặc null nếu được đọc luôn/không phải đường ngoài. */
function externalReadDecision(targetPath, ctx) {
  if (!isPathOutsideWorkspace(targetPath, ctx.workspaceRoot)) return null;
  if (ctx.mode === "accept") return null;
  return { effect: "ask", reason: "Đọc đường dẫn ngoài workspace — cần bạn duyệt", resource: String(targetPath || "") };
}

/**
 * Đánh giá một lời gọi công cụ.
 * @returns {{effect: "allow"|"ask"|"deny", reason?: string, resource: string}}
 */
function evaluatePermission(toolName, args, ctx) {
  const { profile = "build", mode = "ask" } = ctx;

  // --- Profile: explore chỉ tìm/đọc, plan chỉ đọc/kế hoạch ---
  if (profile === "explore" && ["edit", "write", "shell", "patch", "execute"].includes(toolName))
    return { effect: "deny", reason: "Chế độ Explore chỉ tìm và đọc, không sửa file hay chạy lệnh", resource: "*" };
  if (profile === "plan" && ["edit", "write", "shell", "patch", "execute"].includes(toolName))
    return { effect: "deny", reason: "Chế độ Plan chỉ phân tích, không sửa file hay chạy lệnh", resource: "*" };

  switch (toolName) {
    case "read": {
      if (isSecretPath(args?.path))
        return { effect: "deny", reason: "File bí mật không được đọc", resource: String(args?.path || "") };
      const ext = externalReadDecision(args?.path || ".", ctx);
      if (ext) return ext; // ngoài workspace: chờ duyệt (auto/ask), accept thì đọc luôn
      return { effect: "allow", resource: String(args?.path || "") };
    }

    case "glob": {
      const target = String(args?.path || ".");
      if (isSecretPath(target))
        return { effect: "deny", reason: "File bí mật không được đọc", resource: target };
      const ext = externalReadDecision(target, ctx);
      if (ext) return ext;
      return { effect: "allow", resource: String(args?.pattern || "") };
    }

    case "grep": {
      const target = String(args?.path || ".");
      if (isSecretPath(target))
        return { effect: "deny", reason: "File bí mật không được đọc", resource: target };
      const ext = externalReadDecision(target, ctx);
      if (ext) return ext; // ngoài workspace: chờ duyệt (auto/ask), accept thì đọc luôn
      return { effect: "allow", resource: String(args?.pattern || "") };
    }

    case "worktree_list":
      return { effect: "allow", resource: "*" };

    case "worktree_create": {
      if (mode === "ask") return { effect: "ask", reason: "Cần bạn duyệt trước khi tạo worktree", resource: String(args?.name || "") };
      return { effect: "allow", resource: String(args?.name || "") };
    }

    case "worktree_remove": {
      if (mode === "accept") return { effect: "allow", resource: String(args?.name || "") };
      return { effect: "ask", reason: "Xoá worktree cần bạn duyệt (thay đổi chưa commit trong worktree sẽ bị chặn nếu không xoá bắt buộc)", resource: String(args?.name || "") };
    }

    case "execute": {
      if (!String(args?.code || "").trim())
        return { effect: "deny", reason: "Thiếu đoạn code để chạy", resource: "*" };
      if (mode === "ask") return { effect: "ask", reason: "Cần bạn duyệt trước khi chạy đoạn code (mọi thao tác bên trong vẫn qua cổng quyền)", resource: "execute" };
      return { effect: "allow", resource: "execute" };
    }

    case "browser_open":
    case "browser_act":
      if (mode === "accept") return { effect: "allow", resource: String(args?.url || args?.action || "") };
      return { effect: "ask", reason: "Mở trang/thao tác trình duyệt cần bạn duyệt", resource: String(args?.url || args?.action || args?.pageId || "") };

    case "browser_snapshot":
    case "browser_screenshot":
    case "browser_close":
      if (mode === "ask") return { effect: "ask", reason: "Cần bạn duyệt thao tác trình duyệt", resource: String(args?.pageId || "*") };
      return { effect: "allow", resource: String(args?.pageId || "*") };

    case "shell_status":
    case "shell_kill":
    case "shell_write":
      return { effect: "allow", resource: String(args?.jobId || "") };

    case "skill":
      return { effect: "allow", resource: String(args?.id || "") };

    case "subagent": {
      const PROFILE_RANK = { explore: 0, plan: 1, build: 2 };
      const wanted = String(args?.profile || "explore");
      if (!(wanted in PROFILE_RANK))
        return { effect: "deny", reason: "Chế độ subagent không hợp lệ", resource: wanted };
      if (PROFILE_RANK[wanted] > (PROFILE_RANK[profile] ?? 2))
        return { effect: "deny", reason: `Phiên ${profile} không mở được subagent ở chế độ cao hơn (${wanted})`, resource: wanted };
      if (!String(args?.task || "").trim())
        return { effect: "deny", reason: "Thiếu mô tả nhiệm vụ cho subagent", resource: wanted };
      return { effect: "allow", resource: wanted };
    }

    case "question":
      return { effect: "allow", resource: String(args?.question || "") };

    case "patch": {
      const targets = [...String(args?.patch || "").matchAll(/^\*\*\* (?:Add|Update|Delete) File:\s*(.+?)\s*$/gm)].map((m) => m[1]);
      if (!targets.length)
        return { effect: "deny", reason: "Patch rỗng hoặc không đúng định dạng", resource: "*" };
      for (const target of targets) {
        if (isSecretPath(target))
          return { effect: "deny", reason: `Patch chạm file bí mật: ${target}`, resource: target };
        if (isPathOutsideWorkspace(target, ctx.workspaceRoot))
          return { effect: "deny", reason: `Patch nằm ngoài workspace: ${target}`, resource: target };
      }
      if (mode === "ask") return { effect: "ask", reason: "Cần bạn duyệt trước khi áp patch", resource: targets.join(", ") };
      return { effect: "allow", resource: targets.join(", ") };
    }

    case "websearch":
      return { effect: "allow", resource: String(args?.query || "") };

    case "webfetch":
      return { effect: "allow", resource: String(args?.url || "") };

    case "edit":
    case "write": {
      if (isSecretPath(args?.path))
        return { effect: "deny", reason: "Không được sửa file bí mật", resource: String(args?.path || "") };
      if (mode === "ask") return { effect: "ask", reason: "Cần bạn duyệt trước khi sửa file", resource: String(args?.path || "") };
      return { effect: "allow", resource: String(args?.path || "") }; // auto + accept đều cho sửa trong workspace
    }

    case "shell": {
      const cmd = commandText(args);
      const hard = commandHardDeny(cmd);
      if (hard) return { effect: "deny", reason: hard, resource: cmd };
      if (args?.workdir && isPathOutsideWorkspace(String(args.workdir), ctx.workspaceRoot))
        return { effect: "deny", reason: `Thư mục làm việc nằm ngoài workspace: ${args.workdir}`, resource: cmd };
      const escapePath = commandPathOutsideWorkspace(cmd, ctx.workspaceRoot);
      if (escapePath && mode !== "accept")
        return { effect: "ask", reason: `Lệnh truy cập đường dẫn ngoài workspace: ${escapePath} — cần bạn duyệt`, resource: cmd };
      const destructive = DESTRUCTIVE_COMMANDS.find((r) => r.re.test(cmd));
      if (destructive && mode !== "accept")
        return { effect: "ask", reason: destructive.reason, resource: cmd };
      if (mode === "ask") return { effect: "ask", reason: "Cần bạn duyệt trước khi chạy lệnh", resource: cmd };
      if (mode === "accept") return { effect: "allow", resource: cmd };
      // auto: chỉ allowlist kiểm tra thường nhật, còn lại hỏi
      const lower = cmd.toLowerCase();
      if (ALLOW_COMMAND_PREFIXES.some((p) => lower === p || lower.startsWith(p + " ")))
        return { effect: "allow", resource: cmd };
      return { effect: "ask", reason: "Lệnh ngoài allowlist kiểm tra — cần bạn duyệt", resource: cmd };
    }

    default:
      return { effect: "deny", reason: "Công cụ không được hỗ trợ", resource: "*" };
  }
}

export { evaluatePermission, isSecretPath, isPathOutsideWorkspace, commandText, HARD_DENY_COMMANDS, DESTRUCTIVE_COMMANDS, ALLOW_COMMAND_PREFIXES };
