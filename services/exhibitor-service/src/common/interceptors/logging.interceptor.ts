import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';

// INTERCEPTOR: logs every request with its duration. Never logs bodies or tokens (security rule).
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger: Logger;

  constructor(serviceName = 'service') {
    this.logger = new Logger(serviceName);
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest();
    const res = context.switchToHttp().getResponse();
    const started = Date.now();
    return next.handle().pipe(
      tap({
        next: () => this.logger.log(`${req.method} ${req.originalUrl} ${res.statusCode} +${Date.now() - started}ms`),
        error: (err) => this.logger.warn(`${req.method} ${req.originalUrl} ${err?.status ?? 500} +${Date.now() - started}ms`),
      }),
    );
  }
}
