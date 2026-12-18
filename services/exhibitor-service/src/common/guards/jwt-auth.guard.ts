import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AuthUser } from '../roles';

// GUARD #1: verifies the Bearer token signed by the Auth Service and attaches req.user.
// On @Public() routes the token is OPTIONAL: if a valid one is sent we still attach req.user,
// so a public route can show extra data to the owner (e.g. their own draft project).
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const request = context.switchToHttp().getRequest();
    const [type, token] = (request.headers.authorization ?? '').split(' ');
    const hasToken = type === 'Bearer' && !!token;

    if (isPublic) {
      if (hasToken) request.user = await this.jwt.verifyAsync<AuthUser>(token).catch(() => undefined);
      return true;
    }
    if (!hasToken) {
      throw new UnauthorizedException({ code: 'AUTH_TOKEN_MISSING', message: 'Missing bearer token' });
    }
    try {
      request.user = await this.jwt.verifyAsync<AuthUser>(token);
      return true;
    } catch {
      throw new UnauthorizedException({ code: 'AUTH_TOKEN_INVALID', message: 'Invalid or expired token' });
    }
  }
}
