// Router tự viết: pattern "/api/items/:id" -> regex, khớp theo method + pathname.
import { methodNotAllowed, notFound } from "./errors.mjs";

function compilePattern(pattern) {
  const paramNames = [];
  const source = pattern
    .split("/")
    .map((segment) => {
      if (segment.startsWith(":")) {
        paramNames.push(segment.slice(1));
        return "([^/]+)";
      }
      return segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    })
    .join("/");
  return { regex: new RegExp(`^${source}$`), paramNames };
}

export class Router {
  constructor() {
    this.routes = [];
  }

  add(method, pattern, handler) {
    const { regex, paramNames } = compilePattern(pattern);
    this.routes.push({ method: method.toUpperCase(), pattern, handler, regex, paramNames });
    return this;
  }

  get(pattern, handler) { return this.add("GET", pattern, handler); }
  post(pattern, handler) { return this.add("POST", pattern, handler); }
  patch(pattern, handler) { return this.add("PATCH", pattern, handler); }
  put(pattern, handler) { return this.add("PUT", pattern, handler); }
  delete(pattern, handler) { return this.add("DELETE", pattern, handler); }

  /** Trả { handler, params } hoặc ném HttpError 404/405. */
  match(method, pathname) {
    const verb = method.toUpperCase();
    let pathMatched = false;
    for (const route of this.routes) {
      const m = route.regex.exec(pathname);
      if (!m) continue;
      pathMatched = true;
      if (route.method !== verb) continue;
      const params = {};
      route.paramNames.forEach((name, i) => {
        params[name] = decodeURIComponent(m[i + 1]);
      });
      return { handler: route.handler, params, pattern: route.pattern };
    }
    if (pathMatched) throw methodNotAllowed(verb, pathname);
    throw notFound(`Đường dẫn ${pathname}`);
  }

  listRoutes() {
    return this.routes.map((r) => `${r.method} ${r.pattern}`);
  }
}
