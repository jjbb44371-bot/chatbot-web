// Kho lưu todo dạng JSON: đọc/ghi nguyên tử qua file tạm + rename.
import fs from "node:fs";
import path from "node:path";

export class TodoStore {
  constructor(filePath) {
    if (!filePath) throw new Error("TodoStore cần đường dẫn file JSON.");
    this.filePath = path.resolve(filePath);
    this.data = { nextId: 1, items: [] };
    this.load();
  }

  load() {
    if (!fs.existsSync(this.filePath)) {
      this.data = { nextId: 1, items: [] };
      return this.data;
    }
    const raw = fs.readFileSync(this.filePath, "utf8").trim();
    if (!raw) {
      this.data = { nextId: 1, items: [] };
      return this.data;
    }
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.items)) {
        throw new Error("cấu trúc thiếu mảng items");
      }
      this.data = {
        nextId: Number.isInteger(parsed.nextId) ? parsed.nextId : parsed.items.length + 1,
        items: parsed.items,
      };
    } catch (err) {
      throw new Error(`File dữ liệu hỏng (${this.filePath}): ${err.message}`);
    }
    return this.data;
  }

  save() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, `${JSON.stringify(this.data, null, 2)}\n`, "utf8");
    fs.renameSync(tmp, this.filePath);
  }

  add(title, { priority = "medium" } = {}) {
    const now = new Date().toISOString();
    const item = {
      id: this.data.nextId++,
      title,
      priority,
      done: false,
      createdAt: now,
      updatedAt: now,
    };
    this.data.items.push(item);
    this.save();
    return { ...item };
  }

  list() {
    return this.data.items.map((i) => ({ ...i }));
  }

  get(id) {
    const found = this.data.items.find((i) => i.id === id);
    return found ? { ...found } : null;
  }

  complete(id) {
    const found = this.data.items.find((i) => i.id === id);
    if (!found) return null;
    found.done = true;
    found.updatedAt = new Date().toISOString();
    this.save();
    return { ...found };
  }

  remove(id) {
    const idx = this.data.items.findIndex((i) => i.id === id);
    if (idx === -1) return null;
    const [removed] = this.data.items.splice(idx, 1);
    this.save();
    return { ...removed };
  }

  clearCompleted() {
    const before = this.data.items.length;
    this.data.items = this.data.items.filter((i) => !i.done);
    this.save();
    return before - this.data.items.length;
  }

  stats() {
    const total = this.data.items.length;
    const done = this.data.items.filter((i) => i.done).length;
    return { total, done, pending: total - done };
  }
}
