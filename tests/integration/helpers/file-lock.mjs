// Khoá file liên tiến trình cho các test tích hợp.
// Lý do: node --test chạy nhiều test file SONG SONG, nhưng mọi server con
// đều dùng chung SQLite mặc định của dự án (data/chatbot.db +
// coding-agent/data/coding.db, không có env đổi thư mục dữ liệu) và boot
// đồng thời dễ "database is locked" ngay lúc PRAGMA/DDL khởi động.
// Khoá này chỉ xếp hàng các test với nhau; mỗi test vẫn boot server riêng
// trên cổng ngẫu nhiên. Lấy khoá bằng mkdir nguyên tử trong os.tmpdir(),
// tự chiếm lại nếu chủ sở hữu đã chết hoặc khoá quá cũ (test bị kill giữa chừng).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const LOCK_DIR = path.join(os.tmpdir(), "cb-integration-tests.lock");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function lockIsStale(staleMs) {
  try {
    const owner = JSON.parse(fs.readFileSync(path.join(LOCK_DIR, "owner.json"), "utf8"));
    const age = Date.now() - Number(owner.at || 0);
    if (age > staleMs) return true;
    const pid = Number(owner.pid || 0);
    if (pid > 0) {
      try { process.kill(pid, 0); return false; } // chủ còn sống
      catch (e) { return e?.code === "ESRCH"; } // chủ đã chết hẳn
    }
    return age > 30000;
  } catch {
    // Không đọc được owner: chỉ coi là cũ khi thư mục khoá đã tồn tại đủ lâu
    // (tránh giành khoá trong khoảng trống giữa mkdir và ghi owner.json).
    try { return Date.now() - fs.statSync(LOCK_DIR).mtimeMs > 5000; }
    catch { return true; }
  }
}

let heldInProcess = false;

export async function acquireFileLock({ timeoutMs = 1800000, staleMs = 900000 } = {}) {
  // Đã giữ khoá ở top-level của file thì setupIntegration gọi lại là no-op
  // (tránh tự chờ chính mình đến chết trong cùng tiến trình).
  if (heldInProcess) return () => {};
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      fs.mkdirSync(LOCK_DIR);
      try {
        fs.writeFileSync(
          path.join(LOCK_DIR, "owner.json"),
          JSON.stringify({ pid: process.pid, at: Date.now() }),
          "utf8",
        );
      } catch {}
      heldInProcess = true;
      let released = false;
      return () => {
        if (released) return;
        released = true;
        heldInProcess = false;
        try { fs.rmSync(LOCK_DIR, { recursive: true, force: true }); } catch {}
      };
    } catch (e) {
      if (e?.code !== "EEXIST") throw e;
    }
    if (lockIsStale(staleMs)) {
      try { fs.rmSync(LOCK_DIR, { recursive: true, force: true }); } catch {}
      continue;
    }
    if (Date.now() > deadline) {
      throw new Error(`Không lấy được khoá test tích hợp (${LOCK_DIR}) sau ${timeoutMs}ms — còn tiến trình test khác treo?`);
    }
    await sleep(150);
  }
}
