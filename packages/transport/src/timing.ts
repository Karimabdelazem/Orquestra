import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from "@nestjs/common";
import type { Response } from "express";
import { tap } from "rxjs";

// Measure handler latency, not network or streaming duration. No URLs,
// credentials, request bodies or database query values are recorded.
@Injectable()
export class RequestTimingInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const started = performance.now();
    const response = context.switchToHttp().getResponse<Response>();
    return next.handle().pipe(tap({
      next: () => {
        if (!response.headersSent)
          response.setHeader("Server-Timing", "app;dur=" + (performance.now() - started).toFixed(2));
      },
    }));
  }
}
