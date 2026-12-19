import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';

// Team-wide error shape (Orquestra doc §6): { code, message } + status, path, timestamp.
@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse();
    const req = ctx.getRequest();

    const dbCode=(exception as {code?:string})?.code;
    const status = exception instanceof HttpException ? exception.getStatus() : dbCode==='P2002'||dbCode==='P2034'?409:dbCode==='P2025'?404:HttpStatus.INTERNAL_SERVER_ERROR;
    const body = exception instanceof HttpException ? exception.getResponse() : undefined;
    const raw = typeof body === 'object' && body ? (body as Record<string, unknown>) : {};

    // Extra details (e.g. conflictingSession on a 409) are passed through after the standard fields.
    const { statusCode: _s, error: _e, code: _c, message: _m, ...details } = raw;
    res.status(status).json({
      ...details,
      statusCode: status,
      code: (raw.code as string) ?? (dbCode==='P2034'?'RETRY_CONFLICT':dbCode==='P2002'?'ALREADY_EXISTS':typeof body==='string'&&/^[A-Z_]+$/.test(body)?body:HttpStatus[status]) ?? 'ERROR',
      message: raw.message ?? (typeof body === 'string' ? body : 'Internal server error'),
      path: req.originalUrl,
      timestamp: new Date().toISOString(),
    });
  }
}
