import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { InternalKeyGuard } from '../common/guards/internal-key.guard';
import { CatalogService } from './catalog.service';
import { MessageEnvelopeDto } from './message.dto';

// Service-to-service route: the HTTP fallback used when RabbitMQ is not configured.
@ApiTags('internal')
@Controller('recommendations/internal')
export class InternalController {
  constructor(private readonly catalog: CatalogService) {}

  @Public() // no user JWT here – the InternalKeyGuard checks the shared x-internal-key instead
  @UseGuards(InternalKeyGuard)
  @Post('catalog')
  @HttpCode(202)
  @ApiHeader({ name: 'x-internal-key', required: true })
  @ApiOperation({ summary: 'Receive a project.published / event.* message over HTTP (RabbitMQ fallback)' })
  receive(@Body() message: MessageEnvelopeDto) {
    return this.catalog.handle(message);
  }
}
