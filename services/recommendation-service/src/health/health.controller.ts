import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  // Used by the hosting platform's health check and by the gateway. Also handy to wake a sleeping free instance.
  @Public()
  @Get()
  async check() {
    if(!await this.prisma.ping()) throw new ServiceUnavailableException("DATABASE_UNAVAILABLE");
    return {
      status: 'ok',
      service: process.env.SERVICE_NAME ?? 'recommendation-service',
      database: 'up',
      uptimeSeconds: Math.round(process.uptime()),
    };
  }
}
