import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AuthUser } from '../roles';

/** Injects the verified JWT payload: handler(@CurrentUser() user: AuthUser) */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest().user,
);
