// Lỗi HTTP có cấu trúc: handler ném HttpError, server biến thành JSON { error: { code, message } }.

export class HttpError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

export function badRequest(message, details) {
  return new HttpError(400, "bad_request", message, details);
}

export function notFound(what = "Tài nguyên") {
  return new HttpError(404, "not_found", `${what} không tồn tại.`);
}

export function methodNotAllowed(method, pathname) {
  return new HttpError(405, "method_not_allowed", `Phương thức ${method} không được hỗ trợ cho ${pathname}.`);
}

export function toErrorBody(err) {
  const body = { error: { code: err.code, message: err.message } };
  if (err.details !== undefined) body.error.details = err.details;
  return body;
}
