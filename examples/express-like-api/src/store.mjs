// Kho sản phẩm trong bộ nhớ (Map theo id tăng dần). Đủ cho ví dụ API minh hoạ.

export class ItemStore {
  constructor(seed = []) {
    this.items = new Map();
    this.nextId = 1;
    for (const item of seed) this.create(item);
  }

  create({ name, price, stock = 0 }) {
    const item = { id: this.nextId++, name, price, stock };
    this.items.set(item.id, item);
    return { ...item };
  }

  list({ search = null, inStockOnly = false } = {}) {
    let result = [...this.items.values()];
    if (search) {
      const q = String(search).toLowerCase();
      result = result.filter((i) => i.name.toLowerCase().includes(q));
    }
    if (inStockOnly) result = result.filter((i) => i.stock > 0);
    return result.map((i) => ({ ...i })).sort((a, b) => a.id - b.id);
  }

  get(id) {
    const found = this.items.get(id);
    return found ? { ...found } : null;
  }

  update(id, patch) {
    const found = this.items.get(id);
    if (!found) return null;
    Object.assign(found, patch);
    return { ...found };
  }

  remove(id) {
    const found = this.items.get(id);
    if (!found) return null;
    this.items.delete(id);
    return { ...found };
  }
}
