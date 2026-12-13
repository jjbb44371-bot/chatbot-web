import "reflect-metadata";
import * as path from "node:path";
import dotenv from "dotenv";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";
import { LegacyExceptionFilter } from "./common/legacy-exception.filter";
import { BootstrapService } from "./modules/bootstrap/bootstrap.service";

/* Nạp .env cạnh package.json như trước đây (dotenv không ghi đè biến
   môi trường đã đặt từ ngoài). Phải chạy trước khi lõi cũ được nạp. */
dotenv.config({ path: path.join(__dirname, "..", ".env"), quiet: true });

const PORT = Number(process.argv[2] || process.env.PORT || 8080);
const HOST = process.env.HOST || "127.0.0.1";

async function main(): Promise<void> {
  /* bodyParser tắt: các handler lõi cũ tự đọc luồng yêu cầu bằng
     readBody/readJson kèm giới hạn dung lượng riêng (tới 30MB cho
     đính kèm) — bộ phận đọc thân mặc định của Express sẽ nuốt luồng
     và chặn ở 100KB. */
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });

  /* CORS + OPTIONS như bộ định tuyến cũ. */
  app.use((req: any, res: any, next: any) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, Accept");
    /* Header bảo vệ nội dung: chống sniff kiểu dữ liệu và rò rỉ referer;
       riêng nhóm /api/auth không cho bộ nhớ đệm lưu phản hồi (token). */
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    if (String(req.url || "").startsWith("/api/auth")) res.setHeader("Cache-Control", "no-store");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  app.useGlobalFilters(new LegacyExceptionFilter());

  await app.listen(PORT, HOST);

  const bootstrap = app.get(BootstrapService);
  await bootstrap.start(() => {
    const address: any = app.getHttpServer()?.address?.();
    return (address && typeof address === "object" && address.port) || PORT;
  });

  console.log(`Chatbot full-stack (Nest.js) đang chạy tại http://${HOST}:${PORT}  (Ctrl+C để dừng)`);
  console.log("API key phía server (dotenv):", (process.env.NVIDIA_API_KEY || "").trim()
    ? "ĐÃ CÓ — tin nhắn sẽ đi qua máy chủ tới NVIDIA"
    : "chưa có — tạo file .env theo .env.example rồi khởi động lại server");
}

main().catch((error) => {
  console.error("[server] khởi động thất bại:", error);
  process.exit(1);
});
