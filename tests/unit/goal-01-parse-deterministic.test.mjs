import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseGoalBounds, parseGoalCriteria, extractVerifyCommands, progressOf, stripGoalBounds,
} from "../../coding-agent/src/agent/goal-review.js";

test("parseGoalBounds: mặc định 3 lượt / 30 phút, kẹp trần, đọc từ nội dung", () => {
  assert.deepEqual(parseGoalBounds("Làm xong tính năng X"), { maxAttempts: 3, maxMinutes: 30 });
  assert.deepEqual(parseGoalBounds("Làm X [maxAttempts=5, maxMinutes=90]"), { maxAttempts: 5, maxMinutes: 90 });
  assert.deepEqual(parseGoalBounds("Làm X [maxAttempts=99, maxMinutes=999]"), { maxAttempts: 10, maxMinutes: 240 });
  assert.deepEqual(parseGoalBounds("Làm X [maxMinutes=10]"), { maxAttempts: 3, maxMinutes: 10 });
});

test("parseGoalCriteria: checklist - [ ] và fallback toàn văn", () => {
  const text = "Hoàn thiện tính năng:\n- [ ] API chạy\n- [x] Test xanh\n- [ ] Không còn lint";
  assert.deepEqual(parseGoalCriteria(text), ["API chạy", "Test xanh", "Không còn lint"]);
  assert.deepEqual(parseGoalCriteria("Chỉ một việc duy nhất [maxAttempts=2]"), ["Chỉ một việc duy nhất"]);
  assert.deepEqual(parseGoalCriteria(""), []);
});

test("extractVerifyCommands: dòng kiểm tra: và backtick lệnh, tối đa 3, không trùng", () => {
  const text = "kiểm tra: npm run check\nChạy thêm `npm test` và `npm run build`\n`npm test`";
  assert.deepEqual(extractVerifyCommands(text), ["npm run check", "npm test", "npm run build"]);
  assert.deepEqual(extractVerifyCommands("không có lệnh nào"), []);
});

test("progressOf và stripGoalBounds", () => {
  assert.equal(progressOf([{ done: true }, { done: false }, { done: true }, { done: false }]), 50);
  assert.equal(progressOf([]), 0);
  assert.equal(stripGoalBounds("Việc A [maxAttempts=4, maxMinutes=20]"), "Việc A");
});
