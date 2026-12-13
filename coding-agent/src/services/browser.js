"use strict";
import fs from "node:fs";
import path from "node:path";
import * as tools from "../agent/tools.js";
import { cdpBrowsers } from "./browser/cdp.js";
import { h5iPages, h5iClosePage, h5iSnapshotText, openH5iPage, h5iExec, h5iCommand, runCli, normalizeH5iRef, h5iFailureText, h5iWrapperShotCache } from "./browser/h5i.js";
import { ENGINE_ORDER, findBrowserExecutable, detectEngines, chooseEngine, noEngineMessage, assertPublicUrl, isFile, sleep } from "./browser/launch.js";
export const BROWSER_TOOLS = [
  {
    type: "function",
    function: {
      name: "browser_open",
      description: "Mở một trang web bằng trình duyệt headless và trả về bản chụp cấu trúc trang (tiêu đề, liên kết, nút, ô nhập kèm mã tham chiếu e0, e1...). Dùng mã tham chiếu để click/gõ ở browser_act. Hãy tự chọn nhân trình duyệt (engine) phù hợp với công việc ngay khi mở: chỉ đọc tài liệu, bấm liên kết hay điền form cơ bản thì chọn h5i (nhẹ nhất); trang thường cần chạy JavaScript thì chọn lightpanda hoặc obscura; cần độ tương thích cao nhất thì chọn chrome. Chỉ truyền engine khi đã cân nhắc; bỏ qua hoặc để \"auto\" thì hệ thống tự dùng nhân đầu tiên có sẵn theo thứ tự chrome → lightpanda → obscura → h5i.",
      parameters: {
        type: "object",
        properties: {
          url: { type: "string", description: "URL http/https cần mở" },
          engine: { type: "string", enum: ["auto", "chrome", "lightpanda", "obscura", "h5i"], description: "Nhân trình duyệt: hãy tự chọn theo công việc — \"h5i\" cho việc cơ bản (đọc trang, bấm liên kết, điền form đơn giản), \"lightpanda\"/\"obscura\" cho trang cần JavaScript, \"chrome\" cho độ tương thích cao nhất. Bỏ qua hoặc \"auto\" = hệ thống tự chọn nhân đầu tiên có sẵn. Chọn nhân chưa cài sẽ báo lỗi rõ ràng chứ không tự chuyển sang nhân khác." },
        },
        required: ["url"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "browser_snapshot",
      description: "Chụp lại cấu trúc hiện tại của một trang đã mở (sau khi click/điều hướng).",
      parameters: { type: "object", properties: { pageId: { type: "string", description: "Id trang nhận được từ browser_open" } }, required: ["pageId"] },
    },
  },
  {
    type: "function",
    function: {
      name: "browser_act",
      description: "Thao tác trên trang đã mở: click hoặc gõ chữ vào phần tử theo mã tham chiếu (ref) từ bản chụp gần nhất; hoặc navigate tới URL mới. Nếu trang có ô mật khẩu/OTP, quyền điều khiển tự động chuyển cho người dùng (bạn sẽ nhận thông báo trong kết quả) — hãy dừng thao tác trình duyệt và chờ người dùng bàn giao lại, tuyệt đối không tự nhập mật khẩu/OTP của người dùng. Khi người dùng đang điều khiển, mọi lời gọi browser_act đều bị từ chối kèm thông báo rõ ràng.",
      parameters: {
        type: "object",
        properties: {
          pageId: { type: "string" },
          action: { type: "string", enum: ["click", "type", "navigate"], description: "Hành động cần làm" },
          ref: { type: "string", description: "Mã tham chiếu phần tử, ví dụ e3 (bắt buộc với click/type)" },
          value: { type: "string", description: "Nội dung gõ vào với action=type; URL đích với action=navigate" },
        },
        required: ["pageId", "action"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "browser_screenshot",
      description: "Chụp ảnh màn hình trang đã mở, lưu PNG vào thư mục screenshots/ trong workspace và trả về đường dẫn. Sau đó dùng read để xem ảnh nếu model đọc được ảnh.",
      parameters: { type: "object", properties: { pageId: { type: "string" } }, required: ["pageId"] },
    },
  },
  {
    type: "function",
    function: {
      name: "browser_close",
      description: "Đóng một trang đã mở (hoặc toàn bộ trình duyệt nếu không truyền pageId).",
      parameters: { type: "object", properties: { pageId: { type: "string" } } },
    },
  },
];

export const NO_BROWSER_TEXT = "Chưa có nhân trình duyệt nào trên máy chủ này (đã kiểm tra chrome, lightpanda, obscura, h5i). Công cụ browser cần một trong bốn nhân này — ví dụ Chromium headless, hoặc đặt biến môi trường BROWSER_EXECUTABLE / LIGHTPANDA_BIN / OBSCURA_BIN / H5I_BIN trỏ tới binary — hãy báo rõ điều này cho người dùng thay vì đoán nội dung trang.";

/* ===== Quyền điều khiển từng trang: agent hay người dùng =====
   Chỉ một bên điều khiển một trang tại một thời điểm. Người dùng nhận
   quyền qua giao diện (POST /api/coding/browser/control) hoặc tự động
   khi bản chụp phát hiện ô mật khẩu/OTP; khi đó browser_act của agent
   bị từ chối kèm hướng dẫn dừng lại chờ bàn giao. */
export const USER_CONTROL_TEXT = "Người dùng đang trực tiếp điều khiển trang này (ô nhập thông tin nhạy cảm như mật khẩu/OTP hoặc người dùng đã nhận quyền qua giao diện). Hãy dừng mọi thao tác trình duyệt ngay, báo ngắn gọn cho người dùng rằng bạn đang chờ họ thao tác xong và bàn giao lại quyền cho Agent bằng nút trong bảng Trình duyệt.";
const controlByPage = new Map(); // pageId -> {controller:"user", since}
const autoHandoffDone = new Set(); // pageId|url đã tự bàn giao một lần (tránh lặp lại sau khi trả quyền)

export function getBrowserController(pageId) {
  return controlByPage.get(String(pageId || ""))?.controller === "user" ? "user" : "agent";
}

export function setBrowserControl(pageId, controller) {
  findPageRecord(pageId); // ném lỗi nếu trang không tồn tại
  const id = String(pageId);
  if (controller === "user") controlByPage.set(id, { controller: "user", since: Date.now() });
  else controlByPage.delete(id);
  return { pageId: id, controller: controller === "user" ? "user" : "agent" };
}

function clearBrowserControl(pageId) {
  controlByPage.delete(String(pageId || ""));
  for (const k of [...autoHandoffDone]) if (k.startsWith(String(pageId || "") + "|")) autoHandoffDone.delete(k);
}

function snapshotHasSensitiveInput(text) {
  return String(text || "").split("\n").some((line) =>
    /input\[password\]/i.test(line) ||
    (/input\[/i.test(line) && /(otp|mã xác thực|mã otp|one-time|verification code)/i.test(line)));
}

function withHandoffNote(pageId, text) {
  const current = getBrowserController(pageId);
  if (current === "user") return `${text}\n\n[Người dùng đang điều khiển trang này — agent không thao tác thêm.]`;
  if (!snapshotHasSensitiveInput(text)) return text;
  const urlMatch = String(text).match(/\((https?:\/\/[^)\s]+)\)/);
  const key = `${pageId}|${urlMatch?.[1] || ""}`;
  if (autoHandoffDone.has(key)) return text;
  autoHandoffDone.add(key);
  controlByPage.set(String(pageId), { controller: "user", since: Date.now() });
  return `${text}\n\n[Phát hiện ô nhập mật khẩu/OTP: quyền điều khiển trang đã tự động bàn giao cho người dùng qua bảng Trình duyệt. Hãy dừng thao tác trình duyệt, không tự nhập thông tin nhạy cảm, và chờ người dùng bàn giao lại quyền.]`;
}

export function findPageRecord(pageId) {
  const id = String(pageId || "");
  for (const b of Object.values(cdpBrowsers)) {
    const page = b.pages.get(id);
    if (page) return { kind: "cdp", engine: b.engineId, browser: b, page };
  }
  const h5iPage = h5iPages.get(id);
  if (h5iPage) return { kind: "h5i", engine: "h5i", page: h5iPage };
  throw new Error(`Không tìm thấy trang đã mở: ${pageId}`);
}

export async function browserOpen(url, engine) {
  assertPublicUrl(url); // chặn host nội bộ/metadata trước mọi thứ, ở mọi nhân
  const detected = detectEngines();
  const availableIds = detected.filter((d) => d.available).map((d) => d.id);
  let chosen;
  try {
    chosen = chooseEngine(engine, availableIds);
  } catch (e) {
    return e.message;
  }
  if (!chosen) return noEngineMessage(engine, detected);

  if (chosen === "h5i") {
    let page;
    try {
      page = await openH5iPage(url);
    } catch (e) {
      return `Mở trang bằng nhân "h5i" thất bại: ${e?.message || e}`;
    }
    if (!page) return noEngineMessage(engine, detected);
    try {
      return withHandoffNote(page.pageId, await h5iSnapshotText(page));
    } catch (e) {
      await h5iClosePage(page).catch(() => {});
      return `Đã mở trang bằng nhân "h5i" nhưng chụp cấu trúc trang thất bại: ${e?.message || e}`;
    }
  }

  const b = cdpBrowsers[chosen];
  let page;
  try {
    page = await b.openPage(url);
  } catch (e) {
    return `Mở trang bằng nhân "${chosen}" thất bại: ${e?.message || e}`;
  }
  if (!page) {
    return `Nhân "${chosen}" đã được phát hiện nhưng khởi chạy thất bại${b.launchError ? `: ${b.launchError}` : ""}. Hãy báo rõ điều này cho người dùng; thử lại hoặc chọn nhân khác bằng tham số engine.`;
  }
  try {
    return withHandoffNote(page.pageId, await b.snapshot(page));
  } catch (e) {
    try { await b.send("Target.closeTarget", { targetId: page.targetId }).catch(() => {}); b.pages.delete(page.pageId); } catch {}
    return `Đã mở trang bằng nhân "${chosen}" nhưng chụp cấu trúc trang thất bại: ${e?.message || e}`;
  }
}

export async function browserSnapshot(pageId) {
  const rec = findPageRecord(pageId);
  if (rec.kind === "h5i") return withHandoffNote(pageId, await h5iSnapshotText(rec.page));
  return withHandoffNote(pageId, await rec.browser.snapshot(rec.page));
}

export async function browserAct(args) {
  const rec = findPageRecord(args?.pageId);
  if (getBrowserController(args?.pageId) === "user") return USER_CONTROL_TEXT;
  const action = String(args?.action || "");

  if (rec.kind === "h5i") {
    const page = rec.page;
    if (action === "navigate") {
      const url = assertPublicUrl(args?.value || "");
      const u = new URL(url);
      let r;
      if (page.flavor === "engine") {
        r = await h5iExec(page, ["navigate", url], 90000);
      } else {
        const [b, a] = h5iCommand(page, ["open", url, "--allow", u.host]);
        r = await runCli(b, a, 90000);
      }
      if (r.code !== 0) throw new Error(`h5i navigate thất bại: ${h5iFailureText(r)}`);
      return withHandoffNote(args?.pageId, await h5iSnapshotText(page));
    }
    if (action !== "click" && action !== "type") throw new Error(`Hành động không hợp lệ: ${action}`);
    const ref = normalizeH5iRef(args?.ref);
    const r = action === "click"
      ? await h5iExec(page, ["click", ref])
      : await h5iExec(page, ["type", ref, String(args?.value || "")]);
    if (r.code !== 0) throw new Error(`h5i ${action} thất bại: ${h5iFailureText(r)}`);
    await sleep(800);
    return withHandoffNote(args?.pageId, await h5iSnapshotText(page));
  }

  const b = rec.browser;
  const page = rec.page;
  if (action === "navigate") {
    const url = assertPublicUrl(args?.value || "");
    await b.send("Page.navigate", { url }, page.sessionId);
    await b.waitLoad(page, b.loadTimeoutMs());
    return withHandoffNote(args?.pageId, await b.snapshot(page));
  }
  if (action !== "click" && action !== "type") throw new Error(`Hành động không hợp lệ: ${action}`);
  const ref = page.refs.find((r) => r.ref === String(args?.ref || ""));
  if (!ref) throw new Error(`Không tìm thấy phần tử ${args?.ref} trong bản chụp gần nhất — hãy chụp lại trang bằng browser_snapshot`);
  const pathJson = JSON.stringify(ref.cssPath);
  if (action === "click") {
    await b.evaluate(page, `(() => { const el = document.querySelector(${pathJson}); if (!el) return 'not-found'; el.scrollIntoView(); el.click(); return 'clicked'; })()`);
  } else {
    const valJson = JSON.stringify(String(args?.value || ""));
    await b.evaluate(page, `(() => {
      const el = document.querySelector(${pathJson});
      if (!el) return 'not-found';
      el.focus();
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set;
      if (setter) setter.call(el, ${valJson}); else el.value = ${valJson};
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return 'typed';
    })()`);
  }
  await sleep(800);
  return withHandoffNote(args?.pageId, await b.snapshot(page));
}

export async function browserScreenshot(args, workspaceRoot) {
  const rec = findPageRecord(args?.pageId);

  if (rec.kind === "h5i") {
    const page = rec.page;
    const { abs: dirAbs } = tools.resolveInWorkspace(workspaceRoot, "screenshots");
    fs.mkdirSync(dirAbs, { recursive: true });
    const fileName = `browser-${new Date().toISOString().replace(/[:.]/g, "-")}.png`;
    const abs = path.join(dirAbs, fileName);
    if (page.flavor === "wrapper") {
      if (!h5iWrapperShotCache.has(page.bin)) {
        const probe = await runCli(page.bin, ["browser", "screenshot", "--help"], 8000);
        h5iWrapperShotCache.set(page.bin, probe.code === 0);
      }
      if (!h5iWrapperShotCache.get(page.bin)) {
        return `Nhân h5i (dạng wrapper) chưa hỗ trợ chụp màn hình qua CLI hiện có nên không tạo được ảnh. Hãy dùng browser_snapshot để đọc cấu trúc trang, hoặc mở trang bằng nhân chrome/lightpanda/obscura nếu cần ảnh chụp.`;
      }
    }
    const r = await h5iExec(page, ["screenshot", "--path", abs], 60000);
    if (r.code !== 0) throw new Error(`h5i screenshot thất bại: ${h5iFailureText(r)}`);
    if (!isFile(abs)) throw new Error("h5i báo chụp xong nhưng không thấy file ảnh");
    return `Đã lưu ảnh chụp màn hình tại screenshots/${fileName}. Dùng read với path="screenshots/${fileName}" để xem nếu bạn đọc được ảnh.`;
  }

  const b = rec.browser;
  const page = rec.page;
  let r;
  try {
    r = await b.send("Page.captureScreenshot", { format: "png" }, page.sessionId);
  } catch (e) {
    throw new Error(`Nhân "${b.engineId}" chưa hỗ trợ chụp màn hình hoặc chụp thất bại: ${e?.message || e}`);
  }
  if (!r.data) throw new Error(`Nhân "${b.engineId}" chưa hỗ trợ chụp màn hình (CDP không trả dữ liệu ảnh)`);
  const { abs: dirAbs } = tools.resolveInWorkspace(workspaceRoot, "screenshots");
  fs.mkdirSync(dirAbs, { recursive: true });
  const fileName = `browser-${new Date().toISOString().replace(/[:.]/g, "-")}.png`;
  const abs = path.join(dirAbs, fileName);
  fs.writeFileSync(abs, Buffer.from(r.data, "base64"));
  return `Đã lưu ảnh chụp màn hình tại screenshots/${fileName}. Dùng read với path="screenshots/${fileName}" để xem nếu bạn đọc được ảnh.`;
}

export async function browserClose(args) {
  if (!args?.pageId) {
    for (const b of Object.values(cdpBrowsers)) b.closeAll();
    for (const page of [...h5iPages.values()]) await h5iClosePage(page).catch(() => {});
    controlByPage.clear();
    autoHandoffDone.clear();
    return "Đã đóng toàn bộ trình duyệt headless.";
  }
  const pageId = String(args.pageId);
  const rec = findPageRecord(pageId);
  clearBrowserControl(pageId);
  if (rec.kind === "h5i") {
    await h5iClosePage(rec.page);
    return `Đã đóng trang ${pageId}.`;
  }
  await rec.browser.send("Target.closeTarget", { targetId: rec.page.targetId }).catch(() => {});
  rec.browser.pages.delete(pageId);
  return `Đã đóng trang ${pageId}.`;
}

/* ===== Dành cho bảng Trình duyệt của người dùng (cùng session với agent) ===== */
export function listBrowserPages() {
  const out = [];
  for (const b of Object.values(cdpBrowsers)) {
    for (const page of b.pages.values()) {
      out.push({
        pageId: page.pageId, kind: "cdp", engine: b.engineId,
        url: page.url || "", title: page.title || "",
        controller: getBrowserController(page.pageId),
      });
    }
  }
  for (const page of h5iPages.values()) {
    out.push({
      pageId: page.pageId, kind: "h5i", engine: "h5i",
      url: page.url || "", title: page.title || "",
      controller: getBrowserController(page.pageId),
    });
  }
  return out;
}

/* Ảnh màn hình hiện tại để giao diện theo dõi trực tiếp. h5i không có
   khung hình tọa độ nên báo unsupported (giao diện hiện snapshot chữ). */
export async function browserScreenshotData(pageId) {
  const rec = findPageRecord(pageId);
  if (rec.kind === "h5i") return { unsupported: true, pageId: String(pageId), controller: getBrowserController(pageId), engine: "h5i" };
  const b = rec.browser;
  const page = rec.page;
  const r = await b.send("Page.captureScreenshot", { format: "png" }, page.sessionId).catch(() => null);
  if (!r?.data) return { unsupported: true, pageId: String(pageId), controller: getBrowserController(pageId), engine: b.engineId };
  return {
    unsupported: false,
    pageId: String(pageId),
    engine: b.engineId,
    url: page.url || "",
    title: page.title || "",
    controller: getBrowserController(pageId),
    image: `data:image/png;base64,${r.data}`,
  };
}

const SPECIAL_KEYS = {
  Enter: [13, "Enter"], Backspace: [8, "Backspace"], Tab: [9, "Tab"], Escape: [27, "Escape"],
  ArrowDown: [40, "ArrowDown"], ArrowUp: [38, "ArrowUp"], ArrowLeft: [37, "ArrowLeft"], ArrowRight: [39, "ArrowRight"],
  Delete: [46, "Delete"], Home: [36, "Home"], End: [35, "End"], PageDown: [34, "PageDown"], PageUp: [33, "PageUp"],
};

/* Đầu vào trực tiếp của NGƯỜI DÙNG trên chính trang của agent (CDP
   Input.dispatch*). Tọa độ click nhận theo tỉ lệ 0..1 của khung nhìn để
   không phụ thuộc kích thước ảnh hiển thị. Nội dung gõ không bao giờ
   được đưa vào kết quả/log — chỉ trả snapshot cấu trúc sau thao tác. */
export async function browserUserInput(args) {
  const rec = findPageRecord(args?.pageId);
  const kind = String(args?.kind || "");
  if (rec.kind === "h5i") {
    if (kind === "refresh") {
      const text = await h5iSnapshotText(rec.page);
      return { ok: true, unsupported: false, snapshot: text.slice(0, 6000), controller: getBrowserController(args?.pageId) };
    }
    return { ok: false, unsupported: true, error: "Nhân h5i không có điều khiển tọa độ/bàn phím trực tiếp — người dùng xem snapshot chữ và dùng agent để thao tác, hoặc mở trang bằng nhân chrome/lightpanda/obscura nếu cần điều khiển trực tiếp." };
  }
  const b = rec.browser;
  const page = rec.page;
  const sessionId = page.sessionId;
  if (kind === "click") {
    const metrics = await b.evaluate(page, "({ w: innerWidth, h: innerHeight })").catch(() => ({ w: 1280, h: 800 }));
    const x = Math.max(0, Math.min(1, Number(args.x) || 0)) * (Number(metrics?.w) || 1280);
    const y = Math.max(0, Math.min(1, Number(args.y) || 0)) * (Number(metrics?.h) || 800);
    await b.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 }, sessionId);
    await b.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 }, sessionId);
  } else if (kind === "type") {
    const text = String(args.text || "").slice(0, 4000);
    if (text) await b.send("Input.insertText", { text }, sessionId);
  } else if (kind === "key") {
    const key = String(args.key || "");
    const special = SPECIAL_KEYS[key];
    if (special) {
      const [code, name] = special;
      await b.send("Input.dispatchKeyEvent", { type: "keyDown", key: name, code: name, windowsVirtualKeyCode: code }, sessionId);
      await b.send("Input.dispatchKeyEvent", { type: "keyUp", key: name, code: name, windowsVirtualKeyCode: code }, sessionId);
    } else if (key.length === 1) {
      await b.send("Input.dispatchKeyEvent", { type: "keyDown", key, text: key, unmodifiedText: key }, sessionId);
      await b.send("Input.dispatchKeyEvent", { type: "keyUp", key, text: key, unmodifiedText: key }, sessionId);
    } else {
      return { ok: false, error: `Phím không hỗ trợ: ${key}` };
    }
  } else if (kind === "scroll") {
    const deltaY = Number(args.deltaY) || 300;
    await b.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 10, y: 10, deltaY }, sessionId);
  } else if (kind !== "refresh") {
    return { ok: false, error: `Loại đầu vào không hợp lệ: ${kind}` };
  }
  await sleep(600);
  const text = await b.snapshot(page);
  return {
    ok: true, unsupported: false,
    url: page.url || "", title: page.title || "",
    controller: getBrowserController(args?.pageId),
    snapshot: text.slice(0, 6000),
  };
}

export function browserAvailable() {
  return detectEngines().some((d) => d.available);
}

export { findBrowserExecutable, assertPublicUrl, detectEngines, chooseEngine, ENGINE_ORDER };
