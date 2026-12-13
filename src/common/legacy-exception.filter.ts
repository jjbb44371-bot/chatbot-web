import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from "@nestjs/common";

/* Giữ nguyên định dạng lỗi cũ của dự án ({ detail, code? }) thay cho
   định dạng mặc định của Nest, để giao diện không phải đổi. */
@Catch()
export class LegacyExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response: any = exception.getResponse();
      const body = typeof response === "object" && response !== null
        ? response
        : { detail: String((response as any)?.message || response) };
      res.status(status).json(body);
      return;
    }

    const message = exception instanceof Error ? exception.message : String(exception);
    console.error("[server]", exception);
    if (res.headersSent || res.writableEnded) {
      try { res.end(); } catch { /* bỏ qua */ }
      return;
    }
    res.status(500).json({ detail: message });
  }
}
