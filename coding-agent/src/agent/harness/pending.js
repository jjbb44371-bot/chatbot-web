"use strict";
export const pendingApprovals = new Map();
export const pendingQuestions = new Map();

export function resolveQuestion(id, answer) {
  const entry = pendingQuestions.get(id);
  if (!entry) return false;
  pendingQuestions.delete(id);
  entry.resolve(typeof answer === "string" && answer.trim() ? answer.slice(0, 4000) : null);
  return true;
}
export function waitQuestion(id, signal, timeoutMs = 10 * 60 * 1000) {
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

export function resolveApproval(id, approved) {
  const entry = pendingApprovals.get(id);
  if (!entry) return false;
  pendingApprovals.delete(id);
  entry.resolve(!!approved);
  return true;
}
export function waitApproval(id, signal, timeoutMs = 5 * 60 * 1000) {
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

/* Định nghĩa toàn bộ công cụ nằm trong tool-registry.js (một chỗ khai báo). */

