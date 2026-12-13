"use strict";
import { callChatNonStream } from "../services/llm.js";

/* ===== Mục tiêu: phân tích tiêu chí, giới hạn vòng lặp, xác minh độc lập =====
   Người dùng khai báo tiêu chí bằng dòng "- [ ] ..." trong nội dung mục
   tiêu và lệnh kiểm tra độc lập bằng dòng "kiểm tra: <lệnh>" hoặc lệnh
   trong `backtick`. Giới hạn thực thi ghi ở cuối dạng
   "[maxAttempts=3, maxMinutes=30]" (mặc định 3 lượt rà soát, 30 phút). */

export const GOAL_DEFAULTS = { maxAttempts: 3, maxMinutes: 30 };

export function parseGoalBounds(text) {
  const s = String(text || "");
  const num = (re) => {
    const m = s.match(re);
    return m ? Number.parseInt(m[1], 10) : null;
  };
  const attempts = num(/maxAttempts\s*=\s*(\d+)/i);
  const minutes = num(/maxMinutes\s*=\s*(\d+)/i);
  return {
    maxAttempts: attempts && attempts > 0 ? Math.min(10, attempts) : GOAL_DEFAULTS.maxAttempts,
    maxMinutes: minutes && minutes > 0 ? Math.min(240, minutes) : GOAL_DEFAULTS.maxMinutes,
  };
}

export function stripGoalBounds(text) {
  return String(text || "")
    .replace(/\[(?:[^\]]*)?(?:maxAttempts|maxMinutes)[^\]]*\]/gi, "")
    .trim();
}

export function parseGoalCriteria(text) {
  const criteria = [];
  for (const line of String(text || "").split("\n")) {
    const m = line.match(/^\s*-\s*\[\s*[ xX]?\s*\]\s+(.+)$/);
    if (m) criteria.push(m[1].trim());
  }
  if (criteria.length) return criteria;
  const clean = stripGoalBounds(text).replace(/\s+/g, " ").trim();
  return clean ? [clean] : [];
}

export function extractVerifyCommands(text) {
  const out = [];
  const seen = new Set();
  const push = (cmd) => {
    const c = String(cmd || "").trim().replace(/^`+|`+$/g, "").trim();
    if (!c || seen.has(c) || out.length >= 3) return;
    seen.add(c);
    out.push(c);
  };
  for (const line of String(text || "").split("\n")) {
    const km = line.match(/kiểm tra\s*:\s*(.+)$/i);
    if (km) push(km[1]);
  }
  for (const m of String(text || "").matchAll(/`([^`]+)`/g)) {
    if (/^(npm|npx|node|pnpm|yarn|git)\b/.test(m[1].trim())) push(m[1]);
  }
  return out;
}

export function progressOf(criteriaStates) {
  const list = Array.isArray(criteriaStates) ? criteriaStates : [];
  if (!list.length) return 0;
  const done = list.filter((c) => c?.done).length;
  return Math.round((done / list.length) * 100);
}

export async function reviewGoal({ provider, apiKey, model, goal, finalText, signal, criteria = [], verifyResults = [] }) {
  const criteriaTexts = criteria.length ? criteria : parseGoalCriteria(goal);
  const verifyText = verifyResults.length
    ? verifyResults.map((v) => `- lệnh \`${v.command}\` -> ${v.ok ? "ĐẠT (exit 0)" : "TRƯỢT"}\n${String(v.output || "").slice(0, 800)}`).join("\n")
    : "(không có lệnh kiểm tra độc lập nào được khai báo — hãy đối chiếu thật kỹ báo cáo với bằng chứng)";
  try {
    const res = await callChatNonStream({
      provider, apiKey, model, temperature: 0,
      messages: [
        { role: "system", content: "Bạn là người rà soát độc lập. Chỉ trả về JSON đúng dạng {achieved: true/false, reason: lý do ngắn bằng tiếng Việt, criteria: [{done: true/false, evidence: bằng chứng cụ thể trong báo cáo}]}. achieved=true chỉ khi MỌI tiêu chí dưới đây đều có bằng chứng cụ thể trong báo cáo và mọi lệnh kiểm tra độc lập đều ĐẠT; một lệnh kiểm tra TRƯỢT thì achieved bắt buộc false; còn nghi ngờ thì false. Trong evidence phải trích phần báo cáo đã chứng minh tiêu chí đó, không suy đoán." },
        { role: "user", content: `Mục tiêu:\n${goal}\n\nTiêu chí cần đạt:\n${criteriaTexts.map((c, i) => `${i + 1}. ${c}`).join("\n") || "(không tách được tiêu chí riêng — coi toàn bộ mục tiêu là một tiêu chí)"}\n\nKết quả lệnh kiểm tra độc lập do máy chủ tự chạy:\n${verifyText}\n\nBáo cáo kết quả của lượt làm:\n${String(finalText || "").slice(0, 6000)}` },
      ],
      maxTokens: 700, signal,
    });
    if (!res.ok) return { achieved: false, reason: "Không gọi được lượt rà soát lúc này.", criteria: criteriaTexts.map((text) => ({ text, done: false, evidence: "" })), progress: 0, verifyResults };
    const txt = String(res.json?.choices?.[0]?.message?.content || "");
    let achieved = false;
    let reason = txt.slice(0, 300);
    let states = criteriaTexts.map((text) => ({ text, done: false, evidence: "" }));
    const m = txt.match(/\{[\s\S]*\}/);
    if (m) {
      try {
        const j = JSON.parse(m[0]);
        achieved = j.achieved === true;
        if (j.reason) reason = String(j.reason).slice(0, 500);
        if (Array.isArray(j.criteria)) {
          states = criteriaTexts.map((text, i) => ({
            text,
            done: j.criteria[i]?.done === true,
            evidence: String(j.criteria[i]?.evidence || "").slice(0, 300),
          }));
        }
      } catch { /* giữ mặc định chưa đạt */ }
    }
    if (criteriaTexts.length && states.some((s) => !s.done)) achieved = false;
    const failedVerify = verifyResults.filter((v) => !v.ok);
    if (failedVerify.length) {
      achieved = false;
      reason = `Lệnh kiểm tra độc lập thất bại (${failedVerify.map((v) => v.command).join("; ")}). ${reason}`;
    }
    const rawProgress = progressOf(states);
    return {
      achieved, reason, criteria: states,
      /* Lệnh kiểm tra độc lập trượt là cổng cứng: tiến độ không được ghi
         hoàn thành dù báo cáo tự nhận đã xong. */
      progress: achieved ? 100 : (failedVerify.length ? Math.min(rawProgress, 50) : rawProgress),
      verifyResults,
    };
  } catch {
    return { achieved: false, reason: "Lượt rà soát bị gián đoạn.", criteria: criteriaTexts.map((text) => ({ text, done: false, evidence: "" })), progress: 0, verifyResults };
  }
}
