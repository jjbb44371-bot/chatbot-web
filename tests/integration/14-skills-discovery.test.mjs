// 14 — Skills discovery tích hợp: workspace tạm có sẵn
// .opencode/skills/demo/SKILL.md hợp lệ; một lượt chat mock trong đó model
// bị kịch bản ép gọi công cụ `skill` với id "demo" rồi trả nội dung — kiểm
// tra tool result (thân bài skill mẫu) được đưa lại cho model ở lượt sau.
// (Đi qua HTTP + agent thật, không dùng import trực tiếp discoverSkills.)
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setupIntegration, getValidModel, codingChatWithRetry, makeTempWorkspace, mockSawToolContent } from "./helpers/auth.mjs";
import { textItem, toolItem } from "./helpers/mock-provider.mjs";

const BODY_MARKER = "THAN-BAI-SKILL-DEMO-7391";
const FINAL = "Mình đã nạp skill demo và sẽ áp dụng theo hướng dẫn.";

test("chat mock gọi tool skill demo -> tool result chứa thân bài SKILL.md mẫu", { timeout: 600000 }, async (t) => {
  const ws = makeTempWorkspace(t);
  const skillDir = path.join(ws, ".opencode", "skills", "demo");
  fs.mkdirSync(skillDir, { recursive: true });
  fs.writeFileSync(
    path.join(skillDir, "SKILL.md"),
    [
      "---",
      "name: demo",
      "description: Skill demo mẫu cho kiểm thử tích hợp skills discovery",
      "---",
      "# Skill demo",
      `Thân bài skill mẫu với marker ${BODY_MARKER} để kiểm chứng nạp skill.`,
      "Khi áp dụng skill này: trả lời ngắn gọn và nêu rõ marker đã đọc.",
      "",
    ].join("\n"),
    "utf8",
  );

  const ctx = await setupIntegration(t, {
    script: [
      toolItem("skill", { id: "demo" }, "call_skill_1"),
      textItem(FINAL),
    ],
  });
  const { model } = await getValidModel(ctx.baseUrl, ctx.user.token);

  const r = await codingChatWithRetry(ctx.baseUrl, ctx.user.token, {
    message: "Hãy dùng skill demo để hướng dẫn kiểm thử",
    workspace: ws, model, permissionMode: "accept",
  }, ctx.mock);

  assert.equal(r.status, 200, r.text.slice(0, 600));
  assert.ok(
    r.events.some((e) => e.type === "tool.update" && e.part?.toolName === "skill"),
    `phải có tool.update cho skill, events=${JSON.stringify(r.events.map((e) => e.type))}`,
  );
  assert.ok(
    mockSawToolContent(ctx.mock, BODY_MARKER),
    "tool result của lượt skill phải chứa thân bài SKILL.md (marker) và được đưa lại cho model",
  );
  assert.ok(r.text.includes(FINAL), `final text đúng kịch bản, nhận: ${JSON.stringify(r.text)}`);
  assert.equal(ctx.mock.remaining, 0, "phải tiêu thụ đúng 2 kịch bản (skill + text)");
});
