"use strict";
import path from "node:path";
import { HARD_DENY_COMMANDS, DESTRUCTIVE_COMMANDS, ALLOW_COMMAND_PREFIXES, isSecretPath, commandText, commandHardDeny, commandPathOutsideWorkspace, isPathOutsideWorkspace, externalReadDecision } from "./hard-rules.js";
/**
 * Đánh giá một lời gọi công cụ.
 * @returns {{effect: "allow"|"ask"|"deny", reason?: string, resource: string}}
 */
export function evaluatePermission(toolName, args, ctx) {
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

    case "memory":
      return { effect: "allow", resource: String(args?.target || "memory") };

    case "subagent": {
      const PROFILE_RANK = { explore: 0, plan: 1, build: 2 };
      // Lời gọi theo lô (tasks[]): cổng ngoài cho qua, vòng lặp kiểm tra rank
      // và nhiệm vụ riêng cho từng phần tử khi chạy thật.
      if (Array.isArray(args?.tasks) && args.tasks.length)
        return { effect: "allow", resource: `batch:${Math.min(args.tasks.length, 3)}` };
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

export { isSecretPath, isPathOutsideWorkspace, commandText, HARD_DENY_COMMANDS, DESTRUCTIVE_COMMANDS, ALLOW_COMMAND_PREFIXES };
