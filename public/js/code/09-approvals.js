"use strict";
/* ---------- Thẻ duyệt thao tác ---------- */

function applyResolvedToRefs(refs, decision) {
  if (!refs || refs.resolvedDecision === decision) return;
  refs.resolvedDecision = decision;
  refs.resolvedEl.textContent = decision === "deny" ? "Đã từ chối" : "Đã duyệt";
  refs.resolvedEl.className = "approval-resolved" + (decision === "deny" ? " denied" : "");
  refs.resolvedEl.style.display = "";
  if (refs.pendingEl) refs.pendingEl.style.display = "none";
  if (refs.allowBtn) refs.allowBtn.disabled = true;
  if (refs.denyBtn) refs.denyBtn.disabled = true;
}

function markApprovalResolved(approvalId, decision) {
  if (!approvalId || !decision) return;
  const refs = approvalCards.get(approvalId);
  if (refs) applyResolvedToRefs(refs, decision);
  else createApprovalCard({ approvalId }, false, decision);
}

async function decideApproval(approvalId, decision, refs) {
  if (refs.allowBtn) refs.allowBtn.disabled = true;
  if (refs.denyBtn) refs.denyBtn.disabled = true;
  try {
    const res = await fetch("/api/coding/approvals/" + encodeURIComponent(approvalId), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ decision }),
    });
    if (res.status === 401) { expireAuth(); return; }
    if (!res.ok) throw new Error("approval failed");
    applyResolvedToRefs(refs, decision);
  } catch (e) {
    if (refs.allowBtn) refs.allowBtn.disabled = false;
    if (refs.denyBtn) refs.denyBtn.disabled = false;
    refs.resolvedEl.textContent = "Không gửi được quyết định. Vui lòng thử lại.";
    refs.resolvedEl.className = "approval-resolved denied";
    refs.resolvedEl.style.display = "";
  }
}

function createApprovalCard(req, interactive, knownDecision) {
  const approvalId = (req && req.approvalId) || "";
  const card = document.createElement("div");
  card.className = "approval-card";

  const titleEl = document.createElement("div");
  titleEl.className = "approval-title";
  titleEl.textContent = req && req.toolName ? "Cần duyệt thao tác: " + req.toolName : "Cần duyệt thao tác";
  card.appendChild(titleEl);

  if (req && req.reason) {
    const reasonEl = document.createElement("div");
    reasonEl.className = "approval-reason";
    reasonEl.textContent = String(req.reason);
    card.appendChild(reasonEl);
  }
  if (req && req.argsSummary && req.argsSummary !== req.command) {
    const argsEl = document.createElement("div");
    argsEl.className = "tool-args";
    argsEl.textContent = String(req.argsSummary);
    card.appendChild(argsEl);
  }
  if (req && req.command) {
    const cmdEl = document.createElement("pre");
    cmdEl.className = "cmd";
    cmdEl.textContent = String(req.command);
    card.appendChild(cmdEl);
  }
  if (req && req.diff) card.appendChild(buildDiffBox(req.diff));

  let allowBtn = null;
  let denyBtn = null;
  const actionsEl = document.createElement("div");
  actionsEl.className = "approval-actions";
  if (interactive && approvalId) {
    allowBtn = document.createElement("button");
    allowBtn.type = "button";
    allowBtn.className = "btn btn-primary btn-sm";
    allowBtn.textContent = "Duyệt";
    denyBtn = document.createElement("button");
    denyBtn.type = "button";
    denyBtn.className = "btn btn-danger btn-sm";
    denyBtn.textContent = "Từ chối";
    actionsEl.appendChild(allowBtn);
    actionsEl.appendChild(denyBtn);
    card.appendChild(actionsEl);
  }

  const pendingEl = document.createElement("div");
  pendingEl.className = "approval-reason";
  pendingEl.textContent = "Đang chờ duyệt.";
  pendingEl.style.display = !interactive && !knownDecision ? "" : "none";
  card.appendChild(pendingEl);

  const resolvedEl = document.createElement("div");
  resolvedEl.className = "approval-resolved";
  resolvedEl.style.display = "none";
  card.appendChild(resolvedEl);

  timeline.appendChild(card);
  const refs = { card, actionsEl, allowBtn, denyBtn, pendingEl, resolvedEl, resolvedDecision: null };
  if (approvalId) approvalCards.set(approvalId, refs);

  if (interactive && allowBtn && denyBtn) {
    allowBtn.addEventListener("click", () => decideApproval(approvalId, "allow", refs));
    denyBtn.addEventListener("click", () => decideApproval(approvalId, "deny", refs));
  }
  if (knownDecision) applyResolvedToRefs(refs, knownDecision);
  scrollTimeline();
  return refs;
}
