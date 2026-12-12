// Định dạng todo thành văn bản terminal.

const PRIORITY_MARK = { high: "!", medium: "-", low: "." };

export function formatItem(item) {
  const box = item.done ? "[x]" : "[ ]";
  const mark = PRIORITY_MARK[item.priority] ?? "-";
  return `${box} #${item.id} ${mark} ${item.title}`;
}

export function formatList(items) {
  if (!items.length) return "(chưa có todo nào khớp bộ lọc)";
  const width = String(Math.max(...items.map((i) => i.id))).length;
  return items
    .map((item) => {
      const line = formatItem(item);
      return item.id < 10 ** width ? line : line;
    })
    .join("\n");
}

export function formatStats({ total, done, pending }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  return `Tổng: ${total} | Đã xong: ${done} | Đang chờ: ${pending} | Tiến độ: ${pct}%`;
}

export function formatSearchHeader(query, count) {
  return `Tìm "${query}": ${count} kết quả`;
}
