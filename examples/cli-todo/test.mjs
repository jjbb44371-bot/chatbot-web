// Test cho cli-todo: node --test test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { TodoStore } from "./lib/store.mjs";
import { normalizeTitle, validatePriority, validateId } from "./lib/validate.mjs";
import { formatItem, formatStats } from "./lib/format.mjs";
import { parseArgs } from "./lib/parse-args.mjs";
import { filterTodos, searchTodos, sortForDisplay } from "./lib/filter.mjs";
import { runCli } from "./todo.mjs";

function tempStore(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cli-todo-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return new TodoStore(path.join(dir, "todos.json"));
}

test("store: thêm, liệt kê, hoàn thành, xoá và lưu xuống đĩa", (t) => {
  const store = tempStore(t);
  const a = store.add("Mua sữa", { priority: "high" });
  const b = store.add("Đọc sách");
  assert.equal(a.id, 1);
  assert.equal(b.id, 2);
  assert.equal(b.priority, "medium");
  assert.equal(store.list().length, 2);

  assert.equal(store.complete(1).done, true);
  assert.deepEqual(store.stats(), { total: 2, done: 1, pending: 1 });

  const reloaded = new TodoStore(store.filePath);
  assert.equal(reloaded.list().length, 2);
  assert.equal(reloaded.get(1).done, true);

  assert.equal(store.remove(2).title, "Đọc sách");
  assert.equal(store.get(2), null);
  assert.equal(store.clearCompleted(), 1);
  assert.equal(store.list().length, 0);
});

test("validate: tiêu đề, ưu tiên và id", () => {
  assert.equal(normalizeTitle("  mua   sữa "), "mua sữa");
  assert.throws(() => normalizeTitle("   "), /không được để trống/);
  assert.equal(validatePriority("HIGH"), "high");
  assert.throws(() => validatePriority("urgent"), /phải là một trong/);
  assert.equal(validateId("3"), 3);
  assert.throws(() => validateId("abc"), /số nguyên dương/);
  assert.throws(() => validateId(0), /số nguyên dương/);
});

test("format + filter + search + sort", () => {
  const items = [
    { id: 1, title: "Mua sữa", priority: "low", done: true },
    { id: 2, title: "Mua bánh mì", priority: "high", done: false },
    { id: 3, title: "Đọc sách", priority: "medium", done: false },
  ];
  assert.match(formatItem(items[1]), /\[ \] #2 ! Mua bánh mì/);
  assert.match(formatStats({ total: 3, done: 1, pending: 2 }), /Tiến độ: 33%/);
  assert.equal(filterTodos(items, { status: "pending" }).length, 2);
  assert.equal(filterTodos(items, { priority: "high" }).length, 1);
  assert.equal(searchTodos(items, "mua").length, 2);
  assert.deepEqual(sortForDisplay(items).map((i) => i.id), [2, 3, 1]);
});

test("parseArgs: lệnh, --priority=, --file và cờ trạng thái", () => {
  const parsed = parseArgs(["add", "Mua", "sữa", "--priority=high", "--file", "x.json"]);
  assert.equal(parsed.command, "add");
  assert.deepEqual(parsed.rest, ["Mua", "sữa"]);
  assert.equal(parsed.options.priority, "high");
  assert.equal(parsed.options.file, "x.json");
  assert.equal(parseArgs(["list", "--pending"]).options.status, "pending");
  assert.throws(() => parseArgs(["list", "--bogus"]), /không nhận dạng được/);
});

test("runCli: luồng add -> list -> done -> stats qua bộ đệm log", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cli-todo-cli-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "todos.json");
  const lines = [];
  const io = { log: (m) => lines.push(m), error: () => {} };

  assert.equal(runCli(["add", "Học lập trình", "--priority", "high", "--file", file], io), 0);
  assert.equal(runCli(["list", "--file", file], io), 0);
  assert.equal(runCli(["done", "1", "--file", file], io), 0);
  assert.equal(runCli(["stats", "--file", file], io), 0);
  const joined = lines.join("\n");
  assert.match(joined, /Đã thêm \[ \] #1 ! Học lập trình/);
  assert.match(joined, /Đã hoàn thành \[x\] #1/);
  assert.match(joined, /Tổng: 1 \| Đã xong: 1/);
  assert.throws(() => runCli(["done", "99", "--file", file], io), /Không tìm thấy todo/);
});
