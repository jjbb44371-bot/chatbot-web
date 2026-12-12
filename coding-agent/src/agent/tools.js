"use strict";
export { resolveInWorkspace, resolveReadPath, listDir, readFile } from "./tools-core.js";
export { readTool } from "./tools-read.js";
export { globTool, grepTool, globToRegExp } from "./tools-globgrep.js";
export { extractPdfText, extractPdfTextLegacy } from "./tools-pdf.js";
export { makeUnifiedDiff } from "./tools-diff.js";
export { previewEdit, executeEdit } from "./tools-edit.js";
export { parsePatch, previewPatch, executePatch } from "./tools-patch.js";
export { runCommand, SCRIPT_BIN, shellJoin, stripAnsi, usePtyFor, spawnManaged } from "./tools-shell.js";
export { findGitRepoRoot, worktreeCreate, worktreeList, worktreeRemove } from "./tools-worktree.js";
import { readTool } from "./tools-read.js";
import { globTool, grepTool } from "./tools-globgrep.js";

export async function executeReadTool(toolName, args, rootReal, options = {}) {
  const allowExternal = !!options.allowExternal;
  switch (toolName) {
    case "read": return readTool(rootReal, args, allowExternal);
    case "glob": return globTool(rootReal, args, allowExternal);
    case "grep": return grepTool(rootReal, args, allowExternal);
    default: throw new Error(`Công cụ đọc không hỗ trợ: ${toolName}`);
  }
}
