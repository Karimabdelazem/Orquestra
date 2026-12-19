import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '../../../../../packages/transport/src/exhibition-config';
import { timingSafeEqual } from 'crypto';

// GUARD #3: protects service-to-service routes with the shared x-internal-key header
// (used when RabbitMQ is not configured and exhibitor-service sends messages over HTTP).
@Injectable()
export class InternalKeyGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get<string>('INTERNAL_KEY') ?? '';
    const given = String(context.switchToHttp().getRequest().headers['x-internal-key'] ?? '');
    const ok = expected.length > 0 && Buffer.byteLength(given) === Buffer.byteLength(expected) && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
    if (!ok) throw new UnauthorizedException({ code: 'INTERNAL_KEY_INVALID', message: 'Invalid internal key' });
    return true;
  }
}
