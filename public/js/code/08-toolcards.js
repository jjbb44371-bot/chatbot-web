"use strict";
/* ---------- Thẻ công cụ ---------- */

const TOOL_STATUS_LABELS = { running: "Đang chạy", completed: "Hoàn thành", error: "Lỗi" };

function createToolCardRefs() {
  const card = document.createElement("div");
  card.className = "tool-card";
  const head = document.createElement("div");
  head.className = "tool-head";
  const nameEl = document.createElement("span");
  nameEl.className = "tool-name";
  const statusEl = document.createElement("span");
  statusEl.className = "tool-status running";
  head.appendChild(nameEl);
  head.appendChild(statusEl);
  const argsEl = document.createElement("div");
  argsEl.className = "tool-args";
  argsEl.style.display = "none";
  const outputEl = document.createElement("pre");
  outputEl.className = "tool-output";
  outputEl.style.display = "none";
  const diffBox = document.createElement("div");
  diffBox.className = "diff-box";
  diffBox.style.display = "none";
  card.appendChild(head);
  card.appendChild(argsEl);
  card.appendChild(outputEl);
  card.appendChild(diffBox);
  timeline.appendChild(card);
  return { card, nameEl, statusEl, argsEl, outputEl, diffBox };
}

function upsertToolPart(part) {
  if (!part || typeof part !== "object") return null;
  const key = part.id || ("tool_" + Math.random().toString(36).slice(2));
  let refs = toolCards.get(key);
  if (!refs) {
    refs = createToolCardRefs();
    toolCards.set(key, refs);
  }
  const status = ["running", "completed", "error"].includes(part.status) ? part.status : "running";
  refs.nameEl.textContent = part.toolName || "Công cụ";
  refs.statusEl.className = "tool-status " + status;
  refs.statusEl.textContent = TOOL_STATUS_LABELS[status] || status;
  if (part.argsSummary) {
    refs.argsEl.textContent = String(part.argsSummary);
    refs.argsEl.style.display = "";
  }
  if (part.output != null && String(part.output) !== "") {
    refs.outputEl.textContent = String(part.output);
    refs.outputEl.style.display = "";
  }
  if (part.diff) {
    renderDiffInto(refs.diffBox, part.diff);
    refs.diffBox.style.display = "";
  }
  if (part.jobId) ensureJobPoller(part.jobId, refs);
  scrollTimeline();
  return refs;
}
