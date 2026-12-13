"use strict";
/* ---------- Lệnh / (slash commands) ----------
   Gõ / ở đầu ô nhập để mở palette; lệnh dựng sẵn chạy ngay tại trình duyệt,
   lệnh tuỳ chỉnh nạp từ file Markdown trong workspace (xem GET /api/coding/commands):
   $ARGUMENTS = toàn bộ đối số, $1..$n = từng đối số, khối !`lệnh` chạy qua máy chủ. */
function parsePositionalArgs(s) {
  const out = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(String(s || "")))) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}

/* ---------- Goal Dashboard: chip trạng thái + bản trạng thái chi tiết ----------
   Trạng thái lấy từ các goal_marker đã lưu trong phiên (checkpoint sau
   mỗi lượt rà soát) nên tải lại trang/mở lại phiên vẫn khôi phục đúng
   tiến độ; toàn bộ chuỗi marker cũng là lịch sử mục tiêu của phiên. */
let goalChipEl = null;
function ensureGoalChip() {
  if (goalChipEl) return goalChipEl;
  goalChipEl = document.getElementById("goalStatusChip");
  if (goalChipEl) return goalChipEl;
  const head = document.querySelector(".chat-head");
  if (!head) return null;
  goalChipEl = document.createElement("button");
  goalChipEl.id = "goalStatusChip";
  goalChipEl.type = "button";
  goalChipEl.className = "btn btn-ghost btn-sm";
  goalChipEl.style.display = "none";
  goalChipEl.addEventListener("click", () => { showGoalStatus().catch(() => {}); });
  head.appendChild(goalChipEl);
  return goalChipEl;
}
function goalStatusLabel(status) {
  return status === "achieved" ? "Đã hoàn thành" : status === "paused" ? "Đã tạm dừng" : status === "cleared" ? "Đã xóa" : "Đang thực hiện";
}
function updateGoalChip(payload) {
  const chip = ensureGoalChip();
  if (!chip) return;
  const p = payload || {};
  if (!p.goal || p.status === "cleared") { chip.style.display = "none"; chip.textContent = ""; return; }
  const progress = typeof p.progress === "number" ? p.progress : 0;
  chip.style.display = "";
  chip.textContent = `🎯 ${goalStatusLabel(p.status)} ${progress}%`;
  chip.title = `${p.goal}\n${goalStatusLabel(p.status)} · ${progress}%`;
}
function parseGoalCriteriaClient(text) {
  const out = [];
  for (const line of String(text || "").split("\n")) {
    const m = line.match(/^\s*-\s*\[\s*[ xX]?\s*\]\s+(.+)$/);
    if (m) out.push(m[1].trim());
  }
  return out;
}
async function fetchGoalState() {
  if (!currentSessionId) return { latest: null, history: [] };
  const res = await fetch("/api/coding/sessions/" + encodeURIComponent(currentSessionId), {
    headers: { Authorization: "Bearer " + token },
  });
  if (res.status === 401) { expireAuth(); return { latest: null, history: [] }; }
  const data = await res.json().catch(() => ({}));
  const markers = (data.events || []).filter((e) => e.kind === "goal_marker").map((e) => e.payload || {});
  return { latest: markers.length ? markers[markers.length - 1] : null, history: markers };
}
async function showGoalStatus() {
  if (!currentSessionId) { appendErrorBubble("Chưa có phiên nào. Hãy gửi một nhiệm vụ trước rồi đặt mục tiêu bằng /goal <mục tiêu>."); return; }
  const { latest, history } = await fetchGoalState();
  updateGoalChip(latest || {});
  if (!latest || !latest.goal) {
    appendAssistantText("Phiên này chưa có mục tiêu nào.\nĐặt mục tiêu bằng: `/goal <nội dung>`\nCó thể khai báo tiêu chí từng dòng `- [ ] ...`, lệnh kiểm tra độc lập bằng dòng `kiểm tra: <lệnh>` (ví dụ `kiểm tra: npm run check`), và giới hạn `[maxAttempts=3, maxMinutes=30]`.");
    return;
  }
  const p = latest;
  const progress = typeof p.progress === "number" ? p.progress : 0;
  const bar = "█".repeat(Math.round(progress / 10)) + "░".repeat(10 - Math.round(progress / 10));
  const criteria = Array.isArray(p.criteria) && p.criteria.length ? p.criteria
    : parseGoalCriteriaClient(p.goal).map((text) => ({ text, done: false }));
  const attemptsText = `${p.attempts ?? p.attempt ?? 0}/${p.maxAttempts || "?"}`;
  let remaining = "";
  if (p.deadlineAt) {
    const mins = Math.max(0, Math.ceil((Number(p.deadlineAt) - Date.now()) / 60000));
    remaining = ` · Còn lại ~${mins} phút ngân sách`;
  }
  const lines = [
    `🎯 **Mục tiêu:** ${p.goal}`,
    `Trạng thái: **${goalStatusLabel(p.status)}** · Tiến độ: **${progress}%** ${bar} · Đã thử: ${attemptsText}${remaining}`,
  ];
  if (criteria.length) {
    lines.push("", "**Tiêu chí:**");
    for (const c of criteria) lines.push(`${c.done ? "✅" : "⬜"} ${c.text}${c.evidence ? ` — bằng chứng: ${c.evidence}` : ""}`);
  }
  if (Array.isArray(p.verifyResults) && p.verifyResults.length) {
    lines.push("", "**Lệnh kiểm tra độc lập:**");
    for (const v of p.verifyResults) lines.push(`${v.ok ? "✅" : "❌"} \`${v.command}\``);
  }
  if (p.review) lines.push("", `Nhận xét rà soát gần nhất: ${p.review}`);
  const doneMarks = history.filter((h) => h && h.status === "achieved");
  if (doneMarks.length) {
    lines.push("", "**Lịch sử hoàn thành:**");
    for (const h of doneMarks.slice(-3)) lines.push(`- ✅ lúc ${h.completedAt ? new Date(h.completedAt).toLocaleString("vi-VN") : "?"}: ${String(h.goal || "").slice(0, 80)}`);
  }
  lines.push("", "Điều khiển bằng `/goal pause`, `/goal resume`, `/goal clear`; xem trạng thái bằng `/goal status` (hoặc bấm chip 🎯).");
  appendAssistantText(lines.join("\n"));
}

/* ---------- Agent Team: trưởng nhóm chia việc cho subagent song song,
   tự tổng hợp và dựng dự án từ đầu đến cuối trong workspace hiện tại ---------- */
async function runAgentTeam(argsStr) {
  const trimmed = String(argsStr || "").trim();
  if (!trimmed) {
    appendAssistantText("Cách dùng: `/team <mô tả dự án cần tạo từ đầu đến cuối>` · `/team status` xem bảng việc/hộp thư của phiên\nVí dụ: `/team Tạo trang web tĩnh giới thiệu quán cà phê trong thư mục moi-ca-phe gồm index.html, style.css, app.js; có nút xem thực đơn`\nBạn (lead) sẽ tạo nhiệm vụ trên bảng chung, mở các teammate song song — họ tự nhận việc, nhắn tin trực tiếp cho nhau qua hộp thư và báo hoàn thành trên bảng — rồi bạn tổng hợp, tạo toàn bộ file, chạy kiểm tra và báo cáo. Mục tiêu được đặt kèm để hệ thống tự rà soát tới khi đạt (giới hạn mặc định 3 lượt/30 phút, chỉnh bằng hậu tố `[maxAttempts=5, maxMinutes=60]`).");
    return;
  }
  if (trimmed.toLowerCase() === "status") {
    if (!currentSessionId) { appendErrorBubble("Chưa có phiên nào. Hãy chạy một lệnh /team trước."); return; }
    try {
      const res = await fetch("/api/coding/sessions/" + encodeURIComponent(currentSessionId) + "/team", {
        headers: { Authorization: "Bearer " + token },
      });
      const jj = await res.json().catch(() => ({}));
      if (res.status === 401) { expireAuth(); return; }
      if (!res.ok) { appendErrorBubble(jj.detail || "Chưa xem được bảng nhóm lúc này."); return; }
      const tasks = jj.team?.tasks || [];
      const msgs = jj.team?.recentMessages || [];
      if (!tasks.length && !msgs.length) { appendAssistantText("Phiên này chưa có agent team nào (bảng việc trống). Chạy `/team <mô tả dự án>` để khởi động team."); return; }
      const lines = ["**Bảng việc của team:**"];
      for (const tk of tasks) lines.push(`- #${tk.id} [${tk.status}] ${tk.title}${tk.assignee ? ` — ${tk.assignee}` : ""}${tk.dependsOn ? ` (chờ #${tk.dependsOn})` : ""}${tk.result ? ` — ${String(tk.result).slice(0, 160)}` : ""}`);
      if (msgs.length) {
        lines.push("", "**Hộp thư gần nhất:**");
        for (const m of msgs.slice(-10)) lines.push(`- ${m.from} → ${m.to}: ${String(m.body).slice(0, 200)}`);
      }
      appendAssistantText(lines.join("\n"));
    } catch (e) { appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại."); }
    return;
  }
  if (isStreaming) {
    appendAssistantText("Đang có lượt chạy dở — dừng lượt đó để khởi động agent team…");
    await stopStreaming();
  }
  const task = [
    `Bạn là team lead của một agent team. Mục tiêu dự án cần hoàn thành từ đầu đến cuối: ${trimmed}`,
    "",
    "Cách làm việc bắt buộc theo mô hình agent team (mô phỏng Claude Code Agent Teams — bạn tự quyết đội hình và số đợt, không có con số cố định):",
    "1. TRƯỚC KHI mở thành viên: phân tích mục tiêu thành các mảng việc độc lập, rồi TỰ QUYẾT định cần bao nhiêu thành viên và bao nhiêu đợt theo khối lượng thật của công việc. Phần lớn dự án nên bắt đầu 3-5 thành viên; nếu công việc tách được thành nhiều mảng độc lập thật sự thì mở nhiều hơn, nếu chỉ một hai mảng thì mở ít hơn. Mỗi thành viên nên có khoảng 4-6 nhiệm vụ để luôn có việc làm, nhưng đừng chia vụn quá mức.",
    "2. Tạo nhiệm vụ trên BẢNG CHUNG bằng team_task_create: mỗi nhiệm vụ một đầu ra rõ ràng; dependsOn gửi dạng chuỗi các id thật phải chờ, ví dụ \"[54, 55]\" hoặc \"54\" (không dùng chuỗi mô tả); assignee theo tên thành viên bạn sẽ mở. Được phép thêm nhiệm vụ mới giữa chừng khi phát hiện thiếu.",
    "3. Mở thành viên bằng công cụ subagent với tasks, ĐẶT TÊN riêng cho từng người (trường name, ví dụ researcher, designer, tester). Số phần tử một đợt do bạn quyết theo số việc đã sẵn sàng; các việc chạy song song (mặc định tối đa 20 việc cùng lúc, phần dư tự xếp hàng) — KHÔNG có giới hạn 3 việc/đợt. Khi một đợt xong, xem bảng: còn nhiệm vụ chưa xong thì mở ĐỢT TIẾP theo bằng subagent lần nữa, lặp tới khi mọi nhiệm vụ done (hoặc nhiệm vụ hỏng đã được xử lý) — số đợt cũng do bạn quyết, không cố định. CẤM kết thúc lượt bằng văn bản mô tả ý định khi bảng còn việc. Thành viên không mở thêm thành viên; chỉ bạn quản lý đội.",
    "4. Teammates tự nhận việc bằng team_task_claim (việc bị chặn bởi phụ thuộc không nhận được; một việc chỉ một người), nhắn trực tiếp cho nhau bằng team_send_message theo tên khi phát hiện điều đồng đội cần biết, và báo hoàn thành bằng team_task_update kèm kết quả. Bạn theo dõi bằng team_task_list và team_read_inbox giữa các đợt; khi một nhiệm vụ hoàn thành, các nhiệm vụ chờ nó tự được mở khóa.",
    "5. Khi mọi nhiệm vụ trên bảng đã done (hoặc các stuck đã được xử lý), TỰ tổng hợp: trực tiếp tạo và sửa toàn bộ file để dự án hoàn thiện trong workspace hiện tại. Nếu workspace chưa phải là dự án đó, tạo thư mục con riêng cho dự án; tránh hai thành viên sửa cùng một file.",
    "6. Chạy kiểm tra phù hợp (test/lint/build hoặc chạy thử) và sửa lỗi tới khi đạt.",
    "7. Báo cáo cuối gồm: bảng nhiệm vụ cuối cùng (ai làm gì, trạng thái), các giao tiếp đáng chú ý trong hộp thư, cây thư mục đã tạo, cách chạy dự án, và bằng chứng kiểm tra (lệnh đã chạy + kết quả cụ thể).",
  ].join("\n");
  updateGoalChip({ goal: trimmed, status: "active", progress: 0 });
  sendTask(task, { goal: trimmed, team: true });
}

function showShellApprovalCard(info) {
  return new Promise((resolve) => {
    const card = document.createElement("div");
    card.className = "approval-card";
    const titleEl = document.createElement("div");
    titleEl.className = "approval-title";
    titleEl.textContent = "Cần duyệt lệnh shell";
    card.appendChild(titleEl);
    if (info.reason) {
      const r = document.createElement("div");
      r.className = "approval-reason";
      r.textContent = String(info.reason);
      card.appendChild(r);
    }
    const cmdEl = document.createElement("pre");
    cmdEl.className = "cmd";
    cmdEl.textContent = String(info.command || "");
    card.appendChild(cmdEl);
    const actions = document.createElement("div");
    actions.className = "approval-actions";
    const allowBtn = document.createElement("button");
    allowBtn.type = "button"; allowBtn.className = "btn btn-primary btn-sm"; allowBtn.textContent = "Duyệt";
    const denyBtn = document.createElement("button");
    denyBtn.type = "button"; denyBtn.className = "btn btn-danger btn-sm"; denyBtn.textContent = "Từ chối";
    const done = (decision) => {
      allowBtn.disabled = true; denyBtn.disabled = true;
      const note = document.createElement("div");
      note.className = "approval-resolved" + (decision === "deny" ? " denied" : "");
      note.textContent = decision === "deny" ? "Đã từ chối" : "Đã duyệt";
      actions.appendChild(note);
      resolve(decision !== "deny");
    };
    allowBtn.addEventListener("click", async () => {
      try {
        await fetch("/api/coding/approvals/" + encodeURIComponent(info.approvalId), {
          method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
          body: JSON.stringify({ decision: "allow" }),
        });
      } catch (e) {}
      done("allow");
    });
    denyBtn.addEventListener("click", async () => {
      try {
        await fetch("/api/coding/approvals/" + encodeURIComponent(info.approvalId), {
          method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
          body: JSON.stringify({ decision: "deny" }),
        });
      } catch (e) {}
      done("deny");
    });
    actions.append(allowBtn, denyBtn);
    card.appendChild(actions);
    timeline.appendChild(card);
    scrollTimeline();
  });
}

async function execShellBlock(command) {
  const base = { workspace: workspaceInput.value.trim() || DEFAULT_WORKSPACE, command, permissionMode: modeSelect.value || "ask" };
  const callShell = async (extra) => {
    const res = await fetch("/api/coding/commands/shell", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ ...base, ...extra }),
    });
    return { status: res.status, json: await res.json().catch(() => ({})) };
  };
  let { status, json } = await callShell({});
  if (json.status === "approval_required") {
    const ok = await showShellApprovalCard(json);
    if (!ok) return "(Người dùng đã từ chối chạy lệnh shell trong mẫu lệnh.)";
    ({ status, json } = await callShell({ approvalId: json.approvalId }));
  }
  if (status === 200 && json.status === "completed") return String(json.output || "");
  if (json.status === "denied") return "(Lệnh shell đã bị từ chối.)";
  return `(Không chạy được lệnh shell: ${json.detail || "lỗi" })`;
}

async function loadCustomCommands() {
  customCommands = [];
  if (!token) return;
  try {
    const ws = workspaceInput.value.trim() || DEFAULT_WORKSPACE;
    const res = await fetch("/api/coding/commands?workspace=" + encodeURIComponent(ws), {
      headers: { Authorization: "Bearer " + token },
    });
    if (res.status === 401) { expireAuth(); return; }
    if (!res.ok) return;
    const j = await res.json().catch(() => ({}));
    customCommands = Array.isArray(j.commands) ? j.commands : [];
  } catch (e) {}
}

function setSelectValue(sel, value) {
  sel.value = value;
  sel.dispatchEvent(new Event("input", { bubbles: true }));
  sel.dispatchEvent(new Event("change", { bubbles: true }));
}

function builtinCommands() {
  return [
    { name: "new", desc: "Phiên làm việc mới", run: () => newSessionBtn.click() },
    { name: "sessions", desc: "Xem danh sách phiên làm việc", run: () => { sessionList.scrollIntoView({ behavior: "smooth", block: "nearest" }); setCodeStatus("Chọn một phiên ở danh sách bên trái"); } },
    {
      name: "rename", desc: "Đổi tên phiên: /rename <tên mới>",
      run: async (argsStr) => {
        if (!currentSessionId) { appendErrorBubble("Chưa có phiên nào để đổi tên. Hãy gửi một nhiệm vụ trước."); return; }
        if (!argsStr) { appendErrorBubble("Thiếu tên mới. Ví dụ: /rename Sửa lỗi đăng nhập"); return; }
        const res = await fetch("/api/coding/sessions/" + encodeURIComponent(currentSessionId), {
          method: "PATCH", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
          body: JSON.stringify({ title: argsStr }),
        });
        if (res.status === 401) { expireAuth(); return; }
        if (!res.ok) { appendErrorBubble("Đổi tên phiên không thành công. Vui lòng thử lại sau ít phút."); return; }
        await loadSessions();
        setCodeStatus("Đã đổi tên phiên");
      },
    },
    {
      name: "clear", desc: "Xoá ngữ cảnh hội thoại trong phiên hiện tại",
      run: async () => {
        if (!currentSessionId) { resetTimelineState(); return; }
        const res = await fetch("/api/coding/sessions/" + encodeURIComponent(currentSessionId) + "/clear", {
          method: "POST", headers: { Authorization: "Bearer " + token },
        });
        if (res.status === 401) { expireAuth(); return; }
        if (!res.ok) { appendErrorBubble("Xoá ngữ cảnh không thành công. Vui lòng thử lại sau ít phút."); return; }
        resetTimelineState();
        appendAssistantText("Đã xoá ngữ cảnh hội thoại trong phiên này. Các tin nhắn trước đó không còn được gửi cho model nữa; lịch sử hiển thị vẫn giữ nguyên khi bạn mở lại phiên.");
        setCodeStatus("Đã xoá ngữ cảnh");
      },
    },
    {
      name: "compact", desc: "Tóm tắt ngữ cảnh cũ cho gọn",
      run: async () => {
        if (!currentSessionId) { appendErrorBubble("Chưa có phiên nào để tóm tắt. Hãy gửi một nhiệm vụ trước."); return; }
        setCodeStatus("Đang tóm tắt ngữ cảnh…");
        const res = await fetch("/api/coding/sessions/" + encodeURIComponent(currentSessionId) + "/compact", {
          method: "POST", headers: { Authorization: "Bearer " + token },
        });
        if (res.status === 401) { expireAuth(); return; }
        const j = await res.json().catch(() => ({}));
        if (!res.ok) { appendErrorBubble("Tóm tắt ngữ cảnh không thành công. Vui lòng thử lại sau ít phút."); setCodeStatus("Sẵn sàng"); return; }
        await openSession(currentSessionId);
        appendAssistantText("Đã nén ngữ cảnh hội thoại bằng bản tóm tắt ở đầu phiên.");
      },
    },
    {
      name: "export", desc: "Tải transcript phiên (.md)",
      run: async () => {
        if (!currentSessionId) { appendErrorBubble("Chưa có phiên nào để xuất. Hãy gửi một nhiệm vụ trước."); return; }
        const res = await fetch("/api/coding/sessions/" + encodeURIComponent(currentSessionId), {
          headers: { Authorization: "Bearer " + token },
        });
        if (res.status === 401) { expireAuth(); return; }
        if (!res.ok) { appendErrorBubble("Xuất transcript không thành công. Vui lòng thử lại sau ít phút."); return; }
        const data = await res.json().catch(() => ({}));
        const lines = [`# ${data.session?.title || "Phiên làm việc"}`, "", `Workspace: ${data.session?.workspace || ""}`, ""];
        for (const ev of data.events || []) {
          if (ev.kind === "text") lines.push(ev.role === "user" ? `## Bạn\n${ev.content || ""}` : `## AI\n${ev.content || ""}`, "");
          else if (ev.kind === "tool") lines.push(`- Công cụ ${ev.payload?.toolName || ""}: ${ev.payload?.status || ""} ${ev.payload?.argsSummary || ""}`);
        }
        const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "coding-session.md";
        a.click();
        URL.revokeObjectURL(a.href);
      },
    },
    { name: "stop", desc: "Dừng lượt đang chạy", run: () => { if (abortController) { try { abortController.abort(); } catch (e) {} } } },
    { name: "help", desc: "Liệt kê các lệnh /", run: () => appendAssistantText("Các lệnh gõ được trong ô nhiệm vụ:\n" + allSlashCommands().map((c) => `- /${c.name} — ${c.desc}`).join("\n")) },
    { name: "model", desc: "Mở chọn model", run: () => openModelPicker() },
    { name: "models", desc: "Mở chọn model", run: () => openModelPicker() },
    {
      name: "profile", desc: "Đổi chế độ làm việc: /profile build|plan|explore",
      run: (argsStr) => {
        if (!VALID_PROFILES.includes(argsStr)) { appendErrorBubble("Chế độ hợp lệ: build, plan, explore. Ví dụ: /profile plan"); return; }
        setSelectValue(profileSelect, argsStr);
        setCodeStatus(`Chế độ làm việc: ${argsStr}`);
      },
    },
    {
      name: "mode", desc: "Đổi quyền: /mode ask|auto|accept",
      run: (argsStr) => {
        if (!VALID_MODES.includes(argsStr)) { appendErrorBubble("Chế độ quyền hợp lệ: ask, auto, accept. Ví dụ: /mode auto"); return; }
        setSelectValue(modeSelect, argsStr);
        setCodeStatus(`Quyền hạn: ${argsStr}`);
      },
    },
    {
      name: "workspace", desc: "Đổi thư mục workspace: /workspace <đường dẫn>",
      run: (argsStr) => {
        if (!argsStr) { appendErrorBubble("Thiếu đường dẫn. Ví dụ: /workspace workspace/sample-app"); return; }
        workspaceInput.value = argsStr;
        workspaceInput.dispatchEvent(new Event("change", { bubbles: true }));
        loadCustomCommands();
        setCodeStatus(`Workspace: ${argsStr}`);
      },
    },
    { name: "thinking", desc: "Bật/tắt suy luận sâu (chỉ tài khoản)", run: () => setDeepThink(!deepThink) },
    { name: "search", desc: "Bật/tắt tìm kiếm web (chỉ tài khoản)", run: () => setWebSearch(!webSearch) },
    { name: "reload", desc: "Tải lại danh sách model, phiên và lệnh tuỳ chỉnh từ máy chủ", run: async () => { await loadModels(); await loadSessions(); await loadCustomCommands(); setCodeStatus("Đã tải lại từ máy chủ"); } },
    {
      name: "btw",
      desc: "Hỏi nhanh dựa ngữ cảnh phiên, không lưu lịch sử: /btw <câu hỏi>",
      run: async (argsStr) => {
        if (!argsStr) { appendErrorBubble("Thiếu câu hỏi. Ví dụ: /btw File nào xử lý đăng nhập?"); return; }
        if (isStreaming) { appendErrorBubble("Đang có lượt chạy dở — hãy chờ lượt đó xong rồi hỏi nhanh."); return; }
        appendUserBubble(`(hỏi nhanh) ${argsStr}`);
        setCodeStatus("Đang hỏi nhanh…");
        try {
          const res = await fetch("/api/coding/btw", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
            body: JSON.stringify({ sessionId: currentSessionId || undefined, question: argsStr, model: modelSelect.value || "" }),
          });
          const jj = await res.json().catch(() => ({}));
          if (res.status === 401) { expireAuth(); return; }
          if (!res.ok) { appendErrorBubble("Chưa hỏi nhanh được lúc này. Vui lòng thử lại sau ít phút."); return; }
          appendAssistantText(`**Đáp nhanh**\n\n${jj.answer || ""}`);
        } catch (e) {
          appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại.");
        } finally {
          if (token) setCodeStatus("Sẵn sàng");
        }
      },
    },
    {
      name: "init",
      desc: "Tạo/cập nhật AGENTS.md trong workspace",
      run: () => {
        if (profileSelect.value !== "build") setSelectValue(profileSelect, "build");
        sendTask("Hãy tạo hoặc cập nhật file AGENTS.md ở gốc workspace này theo mẫu chuẩn của dự án: gồm (1) giới thiệu ngắn về project và cấu trúc chính, (2) cách chạy và kiểm tra (các lệnh npm có sẵn trong package.json nếu có), (3) quy ước code và phong cách nổi bật quan sát được từ codebase, (4) các vùng/file không nên tự ý sửa. Trước khi viết, hãy đọc cấu trúc workspace và các file cấu hình liên quan. Nếu AGENTS.md đã tồn tại, giữ nguyên phần hữu ích và chỉ bổ sung phần còn thiếu. Sau đó báo cáo ngắn gọn những gì đã tạo/thêm.");
      },
    },
    {
      name: "undo",
      desc: "Hoàn tác lượt sửa file gần nhất trong phiên",
      run: async () => {
        if (!currentSessionId) { appendErrorBubble("Chưa có phiên nào để hoàn tác. Hãy gửi một nhiệm vụ trước."); return; }
        try {
          const res = await fetch("/api/coding/sessions/" + encodeURIComponent(currentSessionId) + "/undo", {
            method: "POST", headers: { Authorization: "Bearer " + token },
          });
          const jj = await res.json().catch(() => ({}));
          if (res.status === 401) { expireAuth(); return; }
          if (!res.ok) { appendErrorBubble("Hoàn tác không thành công. Vui lòng thử lại sau ít phút."); return; }
          if (jj.status === "nothing") appendAssistantText(jj.detail || "Không có lượt sửa nào để hoàn tác trong phiên này.");
          else appendAssistantText(`Đã hoàn tác lượt sửa gần nhất. File đã khôi phục: ${(jj.files || []).join(", ") || "—"}. Gõ /redo để làm lại.`);
        } catch (e) { appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại."); }
      },
    },
    {
      name: "redo",
      desc: "Làm lại lượt vừa hoàn tác",
      run: async () => {
        if (!currentSessionId) { appendErrorBubble("Chưa có phiên nào để làm lại. Hãy gửi một nhiệm vụ trước."); return; }
        try {
          const res = await fetch("/api/coding/sessions/" + encodeURIComponent(currentSessionId) + "/redo", {
            method: "POST", headers: { Authorization: "Bearer " + token },
          });
          const jj = await res.json().catch(() => ({}));
          if (res.status === 401) { expireAuth(); return; }
          if (!res.ok) { appendErrorBubble("Làm lại không thành công. Vui lòng thử lại sau ít phút."); return; }
          if (jj.status === "nothing") appendAssistantText(jj.detail || "Không có lượt nào vừa hoàn tác để làm lại.");
          else appendAssistantText(`Đã làm lại lượt sửa vừa hoàn tác. File đã áp dụng: ${(jj.files || []).join(", ") || "—"}.`);
        } catch (e) { appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại."); }
      },
    },
    {
      name: "fork",
      desc: "Nhân bản phiên hiện tại thành phiên mới",
      run: async () => {
        if (!currentSessionId) { appendErrorBubble("Chưa có phiên nào để nhân bản. Hãy gửi một nhiệm vụ trước."); return; }
        try {
          const res = await fetch("/api/coding/sessions/" + encodeURIComponent(currentSessionId) + "/fork", {
            method: "POST", headers: { Authorization: "Bearer " + token },
          });
          const jj = await res.json().catch(() => ({}));
          if (res.status === 401) { expireAuth(); return; }
          if (!res.ok || !jj.session?.id) { appendErrorBubble("Nhân bản phiên không thành công. Vui lòng thử lại sau ít phút."); return; }
          await loadSessions();
          await openSession(jj.session.id);
          setCodeStatus("Đã nhân bản phiên");
        } catch (e) { appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại."); }
      },
    },
    {
      name: "goal",
      desc: "Đặt mục tiêu cho phiên (xác minh độc lập + tự thử lại có giới hạn): /goal <mục tiêu> · /goal status · pause/resume/clear",
      run: async (argsStr) => {
        const trimmed = String(argsStr || "").trim();
        const sub = trimmed.toLowerCase();
        /* Không đối số hoặc /goal status: mở Goal Dashboard của phiên. */
        if (!trimmed || sub === "status") { await showGoalStatus(); return; }
        if (["pause", "resume", "clear"].includes(sub)) {
          if (!currentSessionId) { appendErrorBubble("Chưa có phiên nào để điều khiển mục tiêu. Hãy gửi một nhiệm vụ trước."); return; }
          /* Pause phải dừng được lượt đang chạy thật (abort luồng), không
             chỉ ghi trạng thái ở máy chủ. */
          if (sub === "pause" && isStreaming) {
            appendAssistantText("Đang dừng lượt đang chạy để tạm dừng mục tiêu…");
            await stopStreaming();
          }
          let jj = {};
          try {
            const res = await fetch("/api/coding/sessions/" + encodeURIComponent(currentSessionId) + "/goal", {
              method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
              body: JSON.stringify({ action: sub }),
            });
            jj = await res.json().catch(() => ({}));
            if (res.status === 401) { expireAuth(); return; }
            if (!res.ok) { appendErrorBubble(jj.detail || "Chưa xử lý được mục tiêu lúc này. Vui lòng thử lại sau ít phút."); return; }
          } catch (e) { appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại."); return; }
          updateGoalChip(jj.status === "cleared" ? {} : jj);
          if (sub === "pause") appendAssistantText("Đã tạm dừng mục tiêu của phiên này. Lượt đang chạy (nếu có) đã được dừng.");
          else if (sub === "clear") appendAssistantText("Đã xoá mục tiêu của phiên này.");
          else {
            /* Resume: tiếp tục thật bằng cách gửi lại nhiệm vụ gần nhất
               kèm mục tiêu đã khôi phục (ngân sách được cấp mới nếu đã hết hạn). */
            if (isStreaming) appendAssistantText("Đã tiếp tục theo dõi mục tiêu; lượt hiện tại sẽ được rà soát theo mục tiêu này.");
            else {
              const bubbles = [...document.querySelectorAll(".user-bubble")];
              const lastUser = bubbles.length ? String(bubbles[bubbles.length - 1].textContent || "").trim() : "";
              appendAssistantText("Đã tiếp tục mục tiêu — đang gửi nhiệm vụ tiếp tục cho agent.");
              sendTask(lastUser ? `Tiếp tục nhiệm vụ trước đó cho tới khi đạt mục tiêu đã đặt:\n${lastUser}` : "Tiếp tục thực hiện mục tiêu đã đặt cho phiên này cho tới khi đạt; khi báo cáo cuối nêu bằng chứng cụ thể cho từng tiêu chí.", { goal: jj.goal || undefined });
            }
          }
          return;
        }
        /* Đặt mục tiêu mới: dừng lượt đang chạy TRƯỚC khi gọi API (tránh
           lưu mục tiêu mà nhiệm vụ không gửi được), lưu mục tiêu, rồi mới
           gửi nhiệm vụ. */
        if (isStreaming) {
          appendAssistantText("Đang có lượt chạy dở — dừng lượt đó để đặt mục tiêu mới…");
          await stopStreaming();
        }
        if (currentSessionId) {
          try {
            const res = await fetch("/api/coding/sessions/" + encodeURIComponent(currentSessionId) + "/goal", {
              method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
              body: JSON.stringify({ action: "set", goal: trimmed }),
            });
            const jj = await res.json().catch(() => ({}));
            if (res.status === 401) { expireAuth(); return; }
            if (!res.ok) { appendErrorBubble(jj.detail || "Chưa đặt được mục tiêu lúc này. Vui lòng thử lại sau ít phút."); return; }
            updateGoalChip(jj);
          } catch (e) { appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại."); return; }
        }
        sendTask(`Mục tiêu cần đạt:\n${trimmed}\n\nHãy thực hiện nhiệm vụ này cho tới khi mục tiêu đạt. Khi báo cáo cuối, nêu rõ bằng chứng đã đạt mục tiêu (file đã đổi, kết quả kiểm tra).`, { goal: trimmed });
      },
    },
    {
      name: "team",
      desc: "Agent team: chia việc cho subagent song song và tạo dự án từ đầu đến cuối",
      run: (argsStr) => runAgentTeam(argsStr),
    },
    {
      name: "agent-team",
      desc: "Như /team: đội ngũ agent tạo dự án hoàn chỉnh từ đầu đến cuối",
      run: (argsStr) => runAgentTeam(argsStr),
    },
    {
      name: "plugins",
      desc: "Xem plugin đã cài (máy chủ + workspace): /plugins",
      run: async () => {
        try {
          const ws = encodeURIComponent(workspaceInput?.value || "");
          const res = await fetch("/api/coding/plugins?workspace=" + ws, {
            headers: { Authorization: "Bearer " + token },
          });
          const jj = await res.json().catch(() => ({}));
          if (res.status === 401) { expireAuth(); return; }
          if (!res.ok) { appendErrorBubble(jj.detail || "Chưa xem được danh sách plugin lúc này."); return; }
          const list = Array.isArray(jj.plugins) ? jj.plugins : [];
          if (!list.length) {
            appendAssistantText("Chưa có plugin nào.\nCách cài plugin:\n- Plugin máy chủ: chép thư mục plugin vào `coding-agent/data/plugins/<tên>/` trên máy chủ (gồm `plugin.json` + file entry), hoặc cài qua API `POST /api/coding/plugins/install`.\n- Plugin theo dự án: đặt trong `<workspace>/.chatbot-plugins/<tên>/` và khai `\"enabled\": true` trong plugin.json thì mới kích hoạt.\nPlugin đóng góp công cụ cho agent và hooks cho harness; chỉ cài plugin tin cậy vì mã plugin chạy trong tiến trình máy chủ.");
            return;
          }
          const lines = ["**Plugin đã phát hiện:**"];
          for (const p of list) {
            lines.push(`- **${p.name}** v${p.version || "?"} (${p.source === "workspace" ? "workspace" : "máy chủ"}) ${p.enabled ? "· đang bật" : "· đang tắt"}${p.trusted ? " · trusted" : ""}${p.tools?.length ? ` · công cụ: ${p.tools.join(", ")}` : ""}${p.error ? ` · ⚠️ ${p.error}` : ""}${p.description ? `\n  ${p.description}` : ""}`);
          }
          appendAssistantText(lines.join("\n"));
        } catch (e) { appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại."); }
      },
    },
    {
      name: "schedule",
      desc: "Hẹn nhắc việc: /schedule add <5m|14:30> <nội dung> · list · pause/resume/delete <id>",
      run: async (argsStr) => {
        const trimmed = String(argsStr || "").trim();
        const usage = "Cách dùng: /schedule add 5m <nội dung> · /schedule add 14:30 <nội dung> · /schedule list · /schedule pause|resume|delete <id ngắn>";
        if (!trimmed) { appendAssistantText(usage); return; }
        try {
          if (trimmed === "list") {
            const res = await fetch("/api/coding/schedules", { headers: { Authorization: "Bearer " + token } });
            if (res.status === 401) { expireAuth(); return; }
            const jj = await res.json().catch(() => ({}));
            if (!res.ok) { appendErrorBubble("Chưa xem được danh sách lịch hẹn lúc này."); return; }
            const list = Array.isArray(jj.schedules) ? jj.schedules : [];
            if (!list.length) { appendAssistantText("Chưa có lịch hẹn nào."); return; }
            const lines = list.map((sc) => `- \`${String(sc.id).slice(0, 8)}\` lúc ${new Date(sc.run_at).toLocaleString("vi-VN")} [${sc.status}] ${String(sc.prompt || "").slice(0, 80)}`);
            appendAssistantText("**Lịch hẹn của bạn**\n" + lines.join("\n"));
            return;
          }
          const actionMatch = trimmed.match(/^(pause|resume|delete)\s+(\S+)$/);
          if (actionMatch) {
            const res = await fetch("/api/coding/schedules/" + encodeURIComponent(actionMatch[2]) + "/" + actionMatch[1], {
              method: "POST", headers: { Authorization: "Bearer " + token },
            });
            if (res.status === 401) { expireAuth(); return; }
            if (!res.ok) { appendErrorBubble("Không tìm thấy lịch hẹn đó. Hãy xem lại bằng /schedule list."); return; }
            appendAssistantText(actionMatch[1] === "delete" ? "Đã xoá lịch hẹn." : actionMatch[1] === "pause" ? "Đã tạm dừng lịch hẹn." : "Đã tiếp tục lịch hẹn.");
            return;
          }
          const addMatch = trimmed.match(/^add\s+(?:(\d+)m|(\d{1,2}):(\d{2}))\s+([\s\S]+)$/);
          if (addMatch) {
            let runAt;
            if (addMatch[1]) runAt = Date.now() + Number(addMatch[1]) * 60000;
            else {
              runAt = new Date();
              runAt.setHours(Number(addMatch[2]), Number(addMatch[3]), 0, 0);
              if (runAt.getTime() <= Date.now()) runAt.setDate(runAt.getDate() + 1);
              runAt = runAt.getTime();
            }
            const res = await fetch("/api/coding/schedules", {
              method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
              body: JSON.stringify({
                prompt: addMatch[4].trim(),
                runAt,
                workspace: workspaceInput.value.trim() || DEFAULT_WORKSPACE,
                sessionId: currentSessionId || undefined,
                profile: profileSelect.value || "build",
                mode: modeSelect.value || "ask",
                model: modelSelect.value || undefined,
              }),
            });
            const jj = await res.json().catch(() => ({}));
            if (res.status === 401) { expireAuth(); return; }
            if (!res.ok) { appendErrorBubble("Chưa hẹn được lúc này. Vui lòng thử lại sau ít phút."); return; }
            appendAssistantText(`Đã hẹn lúc **${new Date(runAt).toLocaleString("vi-VN")}**: ${addMatch[4].trim()}`);
            return;
          }
          appendAssistantText(usage);
        } catch (e) {
          appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại.");
        }
      },
    },
    {
      name: "mcp",
      desc: "Xem trạng thái các máy chủ MCP và công cụ của chúng",
      run: async () => {
        setCodeStatus("Đang kiểm tra máy chủ MCP…");
        try {
          const res = await fetch("/api/coding/mcp/status", { headers: { Authorization: "Bearer " + token } });
          if (res.status === 401) { expireAuth(); return; }
          const jj = await res.json().catch(() => ({}));
          if (!res.ok) { appendErrorBubble("Chưa xem được trạng thái MCP lúc này. Vui lòng thử lại sau ít phút."); return; }
          const servers = Array.isArray(jj.servers) ? jj.servers : [];
          if (!servers.length) {
            appendAssistantText("Chưa khai báo máy chủ MCP nào. (Quản trị viên khai trong file cấu hình MCP của dự án.)");
            return;
          }
          const statusLabel = (st) => st === "connected" ? "đã kết nối" : st === "disabled" ? "đã tắt" : "lỗi kết nối";
          const lines = servers.map((sv) => {
            const toolsTxt = (sv.tools || []).length ? (sv.tools || []).join(", ") : "(chưa có công cụ)";
            const errTxt = sv.error ? ` — ${sv.error}` : "";
            return `- **${sv.name}** [${statusLabel(sv.status)}${sv.transport ? ", " + sv.transport : ""}${sv.era ? ", era " + sv.era : ""}${sv.trusted ? ", tin cậy" : ""}]${errTxt}: ${toolsTxt}`;
          });
          appendAssistantText("**Máy chủ MCP**\n" + lines.join("\n"));
        } catch (e) {
          appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại.");
        } finally {
          if (token) setCodeStatus("Sẵn sàng");
        }
      },
    },
    {
      name: "agents", desc: "Liệt kê chế độ agent hiện có",
      run: () => {
        appendAssistantText("**Các chế độ agent của trang Code**\n- `build` — được sửa file và chạy lệnh kiểm tra theo quyền đã chọn.\n- `plan` — chỉ phân tích và đề xuất kế hoạch, không sửa file.\n- `explore` — chỉ tìm kiếm và đọc để trả lời câu hỏi về codebase.\n\nĐổi nhanh bằng `/profile build`, `/profile plan` hoặc `/profile explore`.");
        profileSelect.focus();
      },
    },
    {
      name: "usage", desc: "Thống kê phiên hiện tại",
      run: () => appendAssistantText([
        "**Thống kê phiên hiện tại**",
        `- Model: ${modelSelect.value || "chưa chọn"}`,
        `- Workspace: ${workspaceInput.value.trim() || DEFAULT_WORKSPACE}`,
        `- Chế độ: ${profileSelect.value} · Quyền: ${modeSelect.value}`,
        `- Số phiên đã lưu: ${sessionsCache.length}`,
        `- Số thẻ công cụ trong phiên này: ${toolCards.size}`,
        `- Số yêu cầu duyệt: ${approvalCards.size}`,
      ].join("\n")),
    },
    {
      name: "diff", desc: "Xem các thay đổi file trong phiên này",
      run: () => {
        const diffs = [];
        toolCards.forEach((refs) => {
          const t = refs.diffBox?.textContent?.trim();
          if (t) diffs.push(t);
        });
        if (!diffs.length) { appendAssistantText("Chưa có thay đổi file nào trong phiên này."); return; }
        appendAssistantText("```diff\n" + diffs.join("\n\n") + "\n```");
      },
    },
    {
      name: "test", desc: "Chạy kiểm tra của workspace qua shell",
      run: () => {
        if (profileSelect.value !== "build") setSelectValue(profileSelect, "build");
        sendTask("Hãy chạy kiểm tra của workspace bằng shell (npm test nếu có, không thì npm run check) và báo cáo kết quả ngắn gọn.");
      },
    },
    {
      name: "review", desc: "Review code tìm lỗi và test còn thiếu: /review <đối tượng>",
      run: (argsStr) => {
        setSelectValue(profileSelect, "plan");
        sendTask(`Review ${argsStr || "workspace hiện tại"} for bugs and missing tests. Report bugs first, then missing tests. Hãy dùng grep/read để kiểm tra trước khi kết luận.`);
      },
    },
  ];
}

function allSlashCommands() {
  const list = builtinCommands().map((c) => ({ kind: "builtin", name: c.name, desc: c.desc, run: c.run }));
  for (const c of customCommands) list.push({ kind: "custom", name: c.name, desc: c.description || "Lệnh tuỳ chỉnh", cmd: c });
  return list;
}

function slashQuery() {
  const v = taskInput.value;
  if (!v.startsWith("/") || v.includes("\n")) return null;
  const sp = v.indexOf(" ");
  return (sp === -1 ? v.slice(1) : v.slice(1, sp)).toLowerCase();
}

function closePalette() {
  commandPalette.style.display = "none";
  paletteItems = [];
  paletteIndex = 0;
}

function renderPalette() {
  const q = slashQuery();
  if (q === null) { closePalette(); return; }
  paletteItems = allSlashCommands().filter((c) => c.name.toLowerCase().includes(q));
  if (!paletteItems.length) {
    commandPalette.innerHTML = '<div class="command-empty">Không tìm thấy lệnh phù hợp</div>';
    commandPalette.style.display = "";
    paletteIndex = 0;
    return;
  }
  paletteIndex = Math.min(Math.max(paletteIndex, 0), paletteItems.length - 1);
  commandPalette.innerHTML = "";
  paletteItems.forEach((c, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "command-item" + (i === paletteIndex ? " active" : "");
    const nm = document.createElement("span");
    nm.className = "cmd-name";
    nm.textContent = "/" + c.name;
    const ds = document.createElement("span");
    ds.className = "cmd-desc";
    ds.textContent = c.desc || "";
    b.append(nm, ds);
    b.addEventListener("click", () => { paletteIndex = i; executePaletteSelection(); });
    commandPalette.appendChild(b);
  });
  commandPalette.style.display = "";
}

async function runCustomCommand(cmd, argsStr) {
  if (cmd.agent && VALID_PROFILES.includes(cmd.agent)) setSelectValue(profileSelect, cmd.agent);
  if (cmd.model && [...modelSelect.options].some((o) => o.value === cmd.model)) modelSelect.value = cmd.model;
  const positional = parsePositionalArgs(argsStr);
  let prompt = String(cmd.template || "");
  const blocks = [...prompt.matchAll(/!`([^`]+)`/g)];
  for (const m of blocks) {
    const cmdStr = m[1].replaceAll("$ARGUMENTS", argsStr).replace(/\$(\d+)/g, (_, n) => positional[Number(n) - 1] || "");
    const out = await execShellBlock(cmdStr);
    prompt = prompt.replace(m[0], out);
  }
  const hadPlaceholder = /\$ARGUMENTS|\$\d+/.test(String(cmd.template || ""));
  prompt = prompt.replaceAll("$ARGUMENTS", argsStr).replace(/\$(\d+)/g, (_, n) => positional[Number(n) - 1] || "");
  if (!hadPlaceholder && argsStr) prompt += `\n\n${argsStr}`;
  codeSaveSettings();
  sendTask(prompt.trim());
}

async function executePaletteSelection() {
  const c = paletteItems[paletteIndex];
  if (!c) return;
  const raw = taskInput.value;
  const sp = raw.indexOf(" ");
  const argsStr = sp === -1 ? "" : raw.slice(sp + 1).trim();
  closePalette();
  taskInput.value = "";
  autoResizeTextarea();
  try {
    if (c.kind === "builtin") await c.run(argsStr);
    else await runCustomCommand(c.cmd, argsStr);
  } catch (e) {
    appendErrorBubble("Không thực thi được lệnh này. Vui lòng thử lại sau ít phút.");
  }
}
