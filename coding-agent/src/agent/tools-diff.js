"use strict";
import { structuredPatch, formatPatch } from "diff";
/* Diff thống nhất bằng thư viện diff (structuredPatch + formatPatch, cùng
   cách OpenCode làm trong file-diff) cho mọi sửa nhỏ lẫn lớn; hỏng thì quay
   về thuật toán prefix/suffix tự viết như trước. */
export function makeUnifiedDiffFallback(oldText, newText, rel) {
  const a = String(oldText).split("\n"), b = String(newText).split("\n");
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < (a.length - pre) && suf < (b.length - pre) && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
  const ctxBefore = a.slice(Math.max(0, pre - 3), pre).map((l) => " " + l);
  const removed = a.slice(pre, a.length - suf).map((l) => "-" + l);
  const added = b.slice(pre, b.length - suf).map((l) => "+" + l);
  const ctxAfter = a.slice(a.length - suf, a.length - suf + 3).map((l) => " " + l);
  return [`--- a/${rel}`, `+++ b/${rel}`, ...ctxBefore, ...removed, ...added, ...ctxAfter].join("\n").slice(0, 12000);
}

export function makeUnifiedDiff(oldText, newText, rel) {
  const before = String(oldText ?? "");
  const after = String(newText ?? "");
  if (before === after) return `--- a/${rel}\n+++ b/${rel}`;
  try {
    return formatPatch(structuredPatch(rel, rel, before, after)).slice(0, 12000);
  } catch {
    return makeUnifiedDiffFallback(before, after, rel);
  }
}
