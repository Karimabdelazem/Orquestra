import { Controller, Get } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { ApiTags } from '@nestjs/swagger';
import { Connection } from 'mongoose';
import { Public } from '../common/decorators/public.decorator';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  // Used by the hosting platform's health check and by the gateway. Also handy to wake a sleeping free instance.
  @Public()
  @Get()
  check() {
    return {
      status: 'ok',
      service: process.env.SERVICE_NAME ?? 'recommendation-service',
      database: this.connection.readyState === 1 ? 'up' : 'down',
      uptimeSeconds: Math.round(process.uptime()),
    };
  }
}
