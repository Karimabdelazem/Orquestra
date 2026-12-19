import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';

// Team-wide error shape (Orquestra doc §6): { code, message } + status, path, timestamp.
@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse();
    const req = ctx.getRequest();

    const status = exception instanceof HttpException ? exception.getStatus() : ["P2002","P2025","P2034"].includes((exception as {code?:string})?.code??"") ? HttpStatus.CONFLICT : HttpStatus.INTERNAL_SERVER_ERROR;
    const body = exception instanceof HttpException ? exception.getResponse() : undefined;
    const raw = typeof body === 'object' && body ? (body as Record<string, unknown>) : {};

    res.status(status).json({
      statusCode: status,
      code: (raw.code as string) ?? HttpStatus[status] ?? 'ERROR',
      message: raw.message ?? (typeof body === 'string' ? body : 'Internal server error'),
      path: req.originalUrl,
      timestamp: new Date().toISOString(),
    });
  }
}
