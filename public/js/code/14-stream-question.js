"use strict";
/* ---------- Gửi nhiệm vụ qua SSE ---------- */


/* ---------- Thẻ hỏi người dùng của agent (công cụ question) ---------- */
function createQuestionCard(ev) {
  const questionId = (ev && ev.questionId) || "";
  if (!questionId || questionCards.has(questionId)) return;
  const card = document.createElement("div");
  card.className = "approval-card question-card";
  const titleEl = document.createElement("div");
  titleEl.className = "approval-title";
  titleEl.textContent = "Agent đang hỏi bạn";
  card.appendChild(titleEl);
  const qEl = document.createElement("div");
  qEl.className = "question-text";
  qEl.textContent = String(ev.question || "");
  card.appendChild(qEl);

  const actionsEl = document.createElement("div");
  actionsEl.className = "question-options";
  const options = Array.isArray(ev.options) ? ev.options : [];
  const submitAnswer = async (answer) => {
    const text = String(answer || "").trim();
    if (!text) return;
    try {
      await fetch("/api/coding/questions/" + encodeURIComponent(questionId), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ answer: text }),
      });
    } catch (e) {}
    markQuestionResolved(questionId, text);
  };
  for (const opt of options) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "question-opt";
    b.textContent = String(opt);
    b.addEventListener("click", () => submitAnswer(String(opt)));
    actionsEl.appendChild(b);
  }
  if (options.length) card.appendChild(actionsEl);

  const row = document.createElement("div");
  row.className = "question-row";
  const input = document.createElement("input");
  input.type = "text";
  input.className = "question-input";
  input.placeholder = "Hoặc gõ câu trả lời của bạn…";
  input.addEventListener("keydown", (e2) => {
    if (e2.key === "Enter") { e2.preventDefault(); submitAnswer(input.value); }
  });
  const sendB = document.createElement("button");
  sendB.type = "button";
  sendB.className = "btn btn-primary btn-sm";
  sendB.textContent = "Trả lời";
  sendB.addEventListener("click", () => submitAnswer(input.value));
  row.append(input, sendB);
  card.appendChild(row);

  const resolvedEl = document.createElement("div");
  resolvedEl.className = "approval-resolved";
  resolvedEl.style.display = "none";
  card.appendChild(resolvedEl);

  timeline.appendChild(card);
  questionCards.set(questionId, { card, resolvedEl, input, sendB, optionBtns: [...actionsEl.querySelectorAll("button")] });
  scrollTimeline();
  input.focus();
}
function markQuestionResolved(questionId, answer) {
  const refs = questionCards.get(questionId);
  if (!refs) return;
  questionCards.delete(questionId);
  refs.input.disabled = true;
  refs.sendB.disabled = true;
  refs.optionBtns.forEach((b) => { b.disabled = true; });
  refs.resolvedEl.style.display = "";
  refs.resolvedEl.textContent = answer ? `Bạn đã trả lời: ${answer}` : "Chưa trả lời câu hỏi này.";
}
