"use strict";
/* ===== Agent Harness: điểm vào chung của lớp harness =====
   Agent = Model + Harness. Lớp này gom mọi hạ tầng thực thi quanh vòng
   lặp hội thoại: thực thi công cụ qua cầu nối execute, hàng đợi chờ
   duyệt/hỏi người dùng, tường thuật cho dễ theo dõi, quản lý ngữ cảnh
   (đo token và cắt lịch sử) và hooks trước/sau công cụ. Các module cũ ở
   agent/ (narration.js, pending.js, context-meter.js) chỉ còn là shim
   chuyển tiếp sang đây để tương thích ngược. */
export { executeBridgeCall, runExecuteCode } from "./tool-executor.js";
export { pendingApprovals, pendingQuestions, resolveQuestion, waitQuestion, resolveApproval, waitApproval } from "./pending.js";
export { modelCanSeeImages, summarizeArgs, describeToolCall, findPreviewUrls, narrationForToolCalls } from "./narration.js";
export { trimHistoryForModel, estimateContextTokens, messageTextForSummary, extractTextContent } from "./context-manager.js";
export { registerHook, clearRegisteredHooks, runPreToolHooks, runPostToolHooks, ensureFileHooksLoaded } from "./hooks.js";
