import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';

// GUARD #3: protects service-to-service routes with the shared x-internal-key header
// (used when RabbitMQ is not configured and exhibitor-service sends messages over HTTP).
@Injectable()
export class InternalKeyGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get<string>('INTERNAL_API_KEY') ?? '';
    const given = String(context.switchToHttp().getRequest().headers['x-internal-key'] ?? '');
    const ok = expected.length > 0 && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
    if (!ok) throw new UnauthorizedException({ code: 'INTERNAL_KEY_INVALID', message: 'Invalid internal key' });
    return true;
  }
}
