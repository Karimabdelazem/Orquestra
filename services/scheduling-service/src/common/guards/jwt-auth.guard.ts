import {CanActivate,ExecutionContext,Injectable,UnauthorizedException} from '@nestjs/common';
import {Reflector} from '@nestjs/core';
import {authenticate} from '../../../../../packages/transport/src/http';
import {IS_PUBLIC_KEY} from '../decorators/public.decorator';
import {Role} from '../roles';
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly reflector:Reflector){}
  canActivate(c:ExecutionContext){
    const req=c.switchToHttp().getRequest();
    const open=this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY,[c.getHandler(),c.getClass()]);
    if(!req.headers.authorization?.startsWith('Bearer ')){if(open)return true;throw new UnauthorizedException('TOKEN_REQUIRED');}
    try {
      const a=authenticate(req.headers.authorization.slice(7));
      req.user={sub:a.sub,organizationId:a.organizationId,roles:[a.role.toLowerCase() as Role]};
      return true;
    }catch(e){if(open)return true;throw e;}
  }
}
