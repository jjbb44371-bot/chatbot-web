// Kiểm chứng đầu vào cho CLI todo: tiêu đề, mức ưu tiên, id.

export const PRIORITIES = ["low", "medium", "high"];

export function normalizeTitle(raw) {
  const title = String(raw ?? "").trim().replace(/\s+/g, " ");
  if (!title) throw new Error("Tiêu đề todo không được để trống.");
  if (title.length > 200) throw new Error("Tiêu đề todo tối đa 200 ký tự.");
  return title;
}

export function validatePriority(raw) {
  const value = String(raw ?? "medium").trim().toLowerCase();
  if (!PRIORITIES.includes(value)) {
    throw new Error(`Mức ưu tiên phải là một trong: ${PRIORITIES.join(", ")}. Nhận được: "${raw}".`);
  }
  return value;
}

export function validateId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(`ID todo phải là số nguyên dương. Nhận được: "${raw}".`);
  }
  return id;
}
