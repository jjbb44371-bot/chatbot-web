// Kiểm chứng body sản phẩm trước khi vào store. Gom mọi lỗi trường vào details.
import { HttpError, badRequest } from "./errors.mjs";

function checkNumber(errors, field, value, { min, required, integer = false }) {
  if (value === undefined) {
    if (required) errors.push(`${field} là bắt buộc.`);
    return undefined;
  }
  if (typeof value !== "number" || Number.isNaN(value)) {
    errors.push(`${field} phải là số.`);
    return undefined;
  }
  if (integer && !Number.isInteger(value)) errors.push(`${field} phải là số nguyên.`);
  if (value < min) errors.push(`${field} phải >= ${min}.`);
  return value;
}

export function validateProductInput(body, { partial = false } = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw badRequest("Body phải là một object JSON.");
  }
  const errors = [];
  const out = {};

  if (!partial || body.name !== undefined) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) errors.push("name là bắt buộc và không được để trống.");
    else if (name.length > 120) errors.push("name tối đa 120 ký tự.");
    else out.name = name;
  }
  const price = checkNumber(errors, "price", body.price, { min: 0, required: !partial });
  if (price !== undefined) out.price = price;

  const stock = checkNumber(errors, "stock", body.stock, { min: 0, required: false, integer: true });
  if (stock !== undefined) out.stock = stock;
  else if (!partial && body.stock === undefined) out.stock = 0;

  if (errors.length) {
    throw new HttpError(400, "validation_error", "Dữ liệu không hợp lệ.", errors);
  }
  return out;
}

export function validateIdParam(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw badRequest(`ID phải là số nguyên dương. Nhận được: "${raw}".`);
  }
  return id;
}
