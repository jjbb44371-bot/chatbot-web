// Kho dữ liệu trong bộ nhớ cho ví dụ — không dùng DB thật.
// File này tách riêng để routes chỉ lo HTTP, store chỉ lo dữ liệu.
let nextId = 1;
const items = new Map();

export function listItems() {
  return [...items.values()];
}

export function getItem(id) {
  return items.get(Number(id)) || null;
}

export function createItem({ name }) {
  const item = { id: nextId++, name: String(name || "").trim() };
  if (!item.name) return null;
  items.set(item.id, item);
  return item;
}

export function deleteItem(id) {
  return items.delete(Number(id));
}
