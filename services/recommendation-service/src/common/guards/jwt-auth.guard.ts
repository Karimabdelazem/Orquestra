import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { authenticate } from '../../../../../packages/transport/src/http';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { Role } from '../roles';
@Injectable()
export class JwtAuthGuard implements CanActivate {
 constructor(private readonly reflector:Reflector){}
 canActivate(context:ExecutionContext) {
  const isPublic=this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY,[context.getHandler(),context.getClass()]);
  const req=context.switchToHttp().getRequest();
  try {
   if(!req.headers.authorization?.startsWith("Bearer ")) throw new UnauthorizedException("TOKEN_REQUIRED");
   const a=authenticate(req.headers.authorization.slice(7));
   req.user={sub:a.sub,organizationId:a.organizationId,eventId:a.eventId,roles:[a.role.toLowerCase() as Role]};
   return true;
  } catch(e) { if(isPublic) return true; throw e; }
 }
}
