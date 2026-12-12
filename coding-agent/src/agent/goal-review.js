"use strict";
import { callChatNonStream } from "../services/llm.js";
export async function reviewGoal({ provider, apiKey, model, goal, finalText, signal }) {
  try {
    const res = await callChatNonStream({
      provider, apiKey, model, temperature: 0,
      messages: [
        { role: "system", content: "Bạn là người rà soát độc lập. Chỉ trả về JSON đúng dạng {achieved: true hoặc false, reason: lý do ngắn bằng tiếng Việt}. achieved=true chỉ khi báo cáo dưới đây chứng minh MỌI phần của mục tiêu đã đạt; còn nghi ngờ thì false." },
        { role: "user", content: `Mục tiêu:\n${goal}\n\nBáo cáo kết quả của lượt làm:\n${String(finalText || "").slice(0, 6000)}` },
      ],
      maxTokens: 400, signal,
    });
    if (!res.ok) return { achieved: false, reason: "Không gọi được lượt rà soát lúc này." };
    const txt = String(res.json?.choices?.[0]?.message?.content || "");
    const m = txt.match(/\{[\s\S]*\}/);
    if (m) {
      const j = JSON.parse(m[0]);
      return { achieved: j.achieved === true, reason: String(j.reason || "").slice(0, 500) };
    }
    return { achieved: false, reason: txt.slice(0, 300) };
  } catch {
    return { achieved: false, reason: "Lượt rà soát bị gián đoạn." };
  }
}
