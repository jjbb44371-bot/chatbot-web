// Fixture: tiện ích định dạng. Từ khoá phân biệt duy nhất: topaz-meadow-1188
// fixtureCommonMarker — mẫu dùng chung để test grep nhiều kết quả.

export const fixtureCommonMarker = "topaz-meadow-1188";

export function formatDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export function formatMoney(amount, currency = "đ") {
  const rounded = Math.round(Number(amount) || 0);
  return `${rounded.toLocaleString("vi-VN")} ${currency}`;
}

export function truncate(text, max = 80) {
  const s = String(text ?? "");
  return s.length <= max ? s : `${s.slice(0, Math.max(0, max - 1))}…`;
}

export function slugify(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
