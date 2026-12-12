// 08 — Schedule: tạo lịch hẹn qua POST /api/coding/schedules với runAt
// tương lai gần, liệt kê thấy trong GET, pause rồi resume rồi xoá — kiểm
// tra trạng thái từng bước qua API.
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import { setupIntegration, api, makeTempWorkspace } from "./helpers/auth.mjs";

test("schedule: tạo -> liệt kê -> pause -> resume -> xoá đúng trạng thái từng bước", { timeout: 300000 }, async (t) => {
  const ws = makeTempWorkspace(t);
  const ctx = await setupIntegration(t);
  const token = ctx.user.token;
  const runAt = Date.now() + 10 * 60 * 1000;

  const created = await api(ctx.baseUrl, "/api/coding/schedules", {
    method: "POST", token,
    body: { prompt: "Kiểm tra tiến độ công việc tích hợp", runAt, workspace: ws, profile: "build", mode: "ask" },
  });
  assert.equal(created.status, 201, created.text.slice(0, 400));
  const id = created.json?.schedule?.id;
  assert.ok(id, `response tạo lịch phải có schedule.id, nhận: ${created.text.slice(0, 300)}`);
  assert.equal(created.json.schedule.status, "active");
  assert.equal(created.json.schedule.run_at, runAt);

  const list1 = await api(ctx.baseUrl, "/api/coding/schedules", { token });
  assert.equal(list1.status, 200, list1.text.slice(0, 300));
  const found1 = (list1.json?.schedules || []).find((s) => s.id === id);
  assert.ok(found1, "GET schedules phải liệt kê lịch vừa tạo");
  assert.equal(found1.status, "active");

  const paused = await api(ctx.baseUrl, `/api/coding/schedules/${id}/pause`, { method: "POST", token, body: {} });
  assert.equal(paused.status, 200, paused.text.slice(0, 300));
  assert.equal(paused.json?.schedule?.status, "paused");

  const resumed = await api(ctx.baseUrl, `/api/coding/schedules/${id}/resume`, { method: "POST", token, body: {} });
  assert.equal(resumed.status, 200, resumed.text.slice(0, 300));
  assert.equal(resumed.json?.schedule?.status, "active");

  const deleted = await api(ctx.baseUrl, `/api/coding/schedules/${id}/delete`, { method: "POST", token, body: {} });
  assert.equal(deleted.status, 200, deleted.text.slice(0, 300));
  assert.equal(deleted.json?.ok, true);

  const list2 = await api(ctx.baseUrl, "/api/coding/schedules", { token });
  assert.equal(list2.status, 200);
  assert.ok(
    !(list2.json?.schedules || []).some((s) => s.id === id),
    "sau khi xoá, GET schedules không được còn lịch này",
  );
});
