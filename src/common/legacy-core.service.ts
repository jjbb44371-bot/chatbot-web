import { Injectable } from "@nestjs/common";
import * as path from "node:path";
import { pathToFileURL } from "node:url";

/* Cầu nối tới lõi JavaScript cũ (src/handlers/*.js, src/auth.js, ...).
   Lõi cũ là ESM nên được nạp bằng động tại chỗ — đường dẫn trên đĩa không
   đổi nên mọi đường dẫn __dirname trong lõi (DB, uploads) giữ nguyên.
   Trước khi gọi handler, khôi phục req.url = originalUrl vì Express cắt
   tiền tố mount của router khỏi req.url (handler cũ đọc cả pathname
   lẫn query từ req.url). */
const ROOT_DIR = path.join(__dirname, "..", "..");

/* import() gốc của Node qua Function: TypeScript (đích CommonJS) sẽ biến
   import() trực tiếp thành require(), mà require() không nhận file URL
   cho mô-đun ESM. */
const nativeImport: (specifier: string) => Promise<any> =
  new Function("specifier", "return import(specifier)") as any;

@Injectable()
export class LegacyCoreService {
  private readonly cache = new Map<string, Promise<any>>();

  load(relPath: string): Promise<any> {
    let pending = this.cache.get(relPath);
    if (!pending) {
      pending = nativeImport(pathToFileURL(path.join(ROOT_DIR, relPath)).href);
      this.cache.set(relPath, pending);
    }
    return pending;
  }

  async call(relPath: string, fnName: string, req: any, res: any, ...args: any[]): Promise<any> {
    if (req && typeof req === "object" && (req as any).originalUrl) req.url = (req as any).originalUrl;
    const mod = await this.load(relPath);
    const fn = mod?.[fnName];
    if (typeof fn !== "function") throw new Error(`Handler ${fnName} không tồn tại trong ${relPath}`);
    return fn(req, res, ...args);
  }

  async getAuthUser(req: any): Promise<any> {
    const mod = await this.load("src/auth.js");
    return mod.getAuthUser(req);
  }

  /* Đọc thân JSON bằng dụng cụ của lõi cũ (giới hạn dung lượng riêng của
     từng tuyến vẫn áp dụng trong handler lõi; bodyParser của Nest tắt). */
  async readJson(req: any): Promise<any> {
    const mod = await this.load("src/http-util.js");
    return mod.readJson(req);
  }

  async readBody(req: any, maxBytes?: number): Promise<any> {
    const mod = await this.load("src/http-util.js");
    return maxBytes === undefined ? mod.readBody(req) : mod.readBody(req, maxBytes);
  }
}
