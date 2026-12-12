// Lọc todo theo trạng thái / ưu tiên / từ khoá tìm kiếm.

export function filterTodos(items, { status = "all", priority = null, query = null } = {}) {
  let result = [...items];
  if (status === "done") result = result.filter((i) => i.done);
  else if (status === "pending") result = result.filter((i) => !i.done);
  else if (status !== "all") throw new Error(`Trạng thái lọc không hợp lệ: ${status}`);

  if (priority) result = result.filter((i) => i.priority === priority);

  if (query) {
    const q = String(query).trim().toLowerCase();
    if (q) result = result.filter((i) => i.title.toLowerCase().includes(q));
  }
  return result;
}

export function searchTodos(items, query) {
  return filterTodos(items, { query });
}

export function sortForDisplay(items) {
  const rank = { high: 0, medium: 1, low: 2 };
  return [...items].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    const byPriority = (rank[a.priority] ?? 1) - (rank[b.priority] ?? 1);
    return byPriority !== 0 ? byPriority : a.id - b.id;
  });
}
