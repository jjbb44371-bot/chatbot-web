// 17 — Bảng Trình duyệt + bàn giao quyền điều khiển:
// agent mở trang (CDP) -> người dùng xem ảnh trực tiếp, nhận quyền, thao
// tác thử, trả quyền; agent bị khóa khi người dùng giữ quyền; trang có
// ô mật khẩu tự động bàn giao và phiên vẫn giữ sau khi trả quyền.
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import { setupIntegration, getValidModel, codingChatWithRetry, mockSawToolContent, api } from "./helpers/auth.mjs";
import { textItem, toolItem } from "./helpers/mock-provider.mjs";

/* pageId chỉ có trong tool result của lượt mở trang; các lượt chat sau
   (phiên mới) không mang nó trong lịch sử chữ gửi model nên kịch bản
   động dùng mã trang đã lấy từ API /browser/pages ở bước kiểm tra. */
let knownPageId = "";
const dynAct = () => () => toolItem("browser_act", { pageId: knownPageId, action: "click", ref: "e0" }, "call_dyn_act_" + Math.random().toString(36).slice(2, 6));
const dynSnapshot = () => () => toolItem("browser_snapshot", { pageId: knownPageId }, "call_dyn_snap_" + Math.random().toString(36).slice(2, 6));

test("browser: xem trực tiếp, bàn giao quyền hai chiều, tự bàn giao khi có ô mật khẩu", { timeout: 900000 }, async (t) => {
  const ctx = await setupIntegration(t, {
    script: [
      toolItem("browser_open", { url: "https://example.com" }, "call_open_1"),
      textItem("OPENED_FINAL"),
      dynAct(), textItem("LOCKED_FINAL"),
      dynSnapshot(), textItem("SNAP_FINAL"),
      toolItem("browser_open", { url: "https://the-internet.herokuapp.com/login" }, "call_open_login"),
      textItem("LOGINPAGE_FINAL"),
      dynSnapshot(), textItem("LOGIN_SNAP_FINAL"),
    ],
  });
  const { model } = await getValidModel(ctx.baseUrl, ctx.user.token);
  const chat = (message) => codingChatWithRetry(ctx.baseUrl, ctx.user.token, {
    message, workspace: "workspace/sample-app", model, permissionMode: "accept",
  }, ctx.mock);

  // Agent mở trang; giao diện người dùng thấy đúng trang đó.
  let r = await chat("Mở example.com bằng trình duyệt");
  assert.ok(r.text.includes("OPENED_FINAL"), `nhận: ${r.text}`);
  let pagesRes = await api(ctx.baseUrl, "/api/coding/browser/pages", { token: ctx.user.token });
  assert.equal(pagesRes.status, 200, pagesRes.text.slice(0, 300));
  const page1 = (pagesRes.json.pages || []).find((p) => (p.url || "").includes("example.com")) || pagesRes.json.pages?.[0];
  assert.ok(page1?.pageId, `phải có page đang mở: ${JSON.stringify(pagesRes.json)}`);
  assert.equal(page1.controller, "agent");
  knownPageId = page1.pageId;

  // Ảnh trực tiếp (CDP): lightpanda/chrome đều nên trả được ảnh;
  // nếu nhân hiện tại không chụp được thì unsupported=true là chấp nhận được.
  const shot = await api(ctx.baseUrl, `/api/coding/browser/screenshot?pageId=${page1.pageId}`, { token: ctx.user.token });
  assert.equal(shot.status, 200, shot.text.slice(0, 300));
  const shotSupported = shot.json?.unsupported === false && String(shot.json?.image || "").startsWith("data:image/png");
  if (shotSupported) assert.ok(shot.json.image.length > 1000, "ảnh chụp phải có dữ liệu thật");

  // Người dùng nhận quyền -> thao tác thử (click giữa trang) -> agent bị khóa.
  const take = await api(ctx.baseUrl, "/api/coding/browser/control", { method: "POST", token: ctx.user.token, body: { pageId: page1.pageId, action: "take" } });
  assert.equal(take.json?.controller, "user", JSON.stringify(take.json));
  if (shotSupported) {
    const input = await api(ctx.baseUrl, "/api/coding/browser/input", { method: "POST", token: ctx.user.token, body: { pageId: page1.pageId, kind: "click", x: 0.5, y: 0.5 } });
    assert.equal(input.json?.ok, true, `click của người dùng phải tới được trang: ${input.text.slice(0, 400)}`);
  }
  r = await chat("Agent thử bấm vào trang lần nữa");
  assert.ok(r.text.includes("LOCKED_FINAL"), `agent vẫn kết thúc được sau khi bị khóa quyền, nhận: ${r.text}`);
  assert.ok(mockSawToolContent(ctx.mock, "Người dùng đang trực tiếp điều khiển"), "browser_act phải bị từ chối kèm thông báo bàn giao");

  // Trả quyền -> agent snapshot lại được đúng trang (phiên còn nguyên).
  const release = await api(ctx.baseUrl, "/api/coding/browser/control", { method: "POST", token: ctx.user.token, body: { pageId: page1.pageId, action: "release" } });
  assert.equal(release.json?.controller, "agent");
  r = await chat("Chụp lại cấu trúc trang sau khi được trả quyền");
  assert.ok(r.text.includes("SNAP_FINAL"), `nhận: ${r.text}`);
  assert.ok(mockSawToolContent(ctx.mock, "example.com"), "sau bàn giao agent vẫn ở cùng trang");

  // Trang đăng nhập: ô mật khẩu -> tự động bàn giao cho người dùng.
  r = await chat("Mở trang đăng nhập the-internet");
  assert.ok(r.text.includes("LOGINPAGE_FINAL"), `nhận: ${r.text}`);
  pagesRes = await api(ctx.baseUrl, "/api/coding/browser/pages", { token: ctx.user.token });
  const loginPage = (pagesRes.json.pages || []).find((p) => (p.url || "").includes("the-internet")) || pagesRes.json.pages?.[0];
  assert.ok(loginPage?.pageId, JSON.stringify(pagesRes.json));
  knownPageId = loginPage.pageId;
  assert.equal(loginPage.controller, "user", "gặp ô mật khẩu phải tự động bàn giao quyền cho người dùng");
  assert.ok(mockSawToolContent(ctx.mock, "input[password]"), "snapshot phải nhận diện ô mật khẩu");

  // Trả quyền và snapshot lại: trang đăng nhập vẫn còn (không mở lại từ đầu).
  await api(ctx.baseUrl, "/api/coding/browser/control", { method: "POST", token: ctx.user.token, body: { pageId: loginPage.pageId, action: "release" } });
  r = await chat("Chụp lại trang đăng nhập sau khi trả quyền");
  assert.ok(r.text.includes("LOGIN_SNAP_FINAL"), `nhận: ${r.text}`);
  assert.ok(mockSawToolContent(ctx.mock, "the-internet"), "phiên trang đăng nhập phải được giữ sau bàn giao");
});
